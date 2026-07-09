import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { nanoid } = require('nanoid');
import { User } from '../users/user.entity';
import { MailService } from '../mail/mail.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectRepository(User) private usersRepo: Repository<User>,
    private jwtService: JwtService,
    private config: ConfigService,
    private mailService: MailService,
  ) {}

  private async generateTokens(userId: string) {
    const accessToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.config.get('jwt.secret'),
        expiresIn: this.config.get('jwt.expiresIn'),
      },
    );
    const refreshToken = this.jwtService.sign(
      { sub: userId },
      {
        secret: this.config.get('jwt.refreshSecret'),
        expiresIn: this.config.get('jwt.refreshExpiresIn'),
      },
    );
    const refreshTokenHash = await bcrypt.hash(refreshToken, 10);
    await this.usersRepo.update(userId, { refreshTokenHash });
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto) {
    const existing = await this.usersRepo.findOne({ where: { email: dto.email } });
    if (existing) throw new ConflictException('Email already registered');

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const emailVerificationToken = nanoid(32);

    const user = this.usersRepo.create({
      email: dto.email,
      passwordHash,
      firstName: dto.firstName,
      lastName: dto.lastName,
      emailVerificationToken,
    });
    await this.usersRepo.save(user);

    const verifyUrl = `${this.config.get('app.url')}/auth/verify-email?token=${emailVerificationToken}`;
    await this.mailService.sendEmailVerification(dto.email, verifyUrl);

    return { message: 'Check your email to verify your account' };
  }

  async verifyEmail(token: string) {
    const user = await this.usersRepo.findOne({ where: { emailVerificationToken: token } });
    if (!user) throw new BadRequestException('Invalid or expired token');

    user.emailVerified = true;
    (user as any).emailVerificationToken = null;
    await this.usersRepo.save(user);

    return this.generateTokens(user.id);
  }

  async login(dto: LoginDto) {
    const user = await this.usersRepo.findOne({ where: { email: dto.email } });
    if (!user) throw new UnauthorizedException('Invalid credentials');

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) throw new UnauthorizedException('Invalid credentials');

    if (!user.emailVerified) throw new ForbiddenException('Please verify your email first');

    const tokens = await this.generateTokens(user.id);
    return {
      ...tokens,
      user: { id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName },
    };
  }

  async refreshTokens(userId: string, refreshToken: string) {
    const user = await this.usersRepo.findOne({ where: { id: userId } });
    if (!user || !user.refreshTokenHash) throw new UnauthorizedException();

    const valid = await bcrypt.compare(refreshToken, user.refreshTokenHash);
    if (!valid) throw new UnauthorizedException();

    return this.generateTokens(user.id);
  }

  async forgotPassword(email: string) {
    const user = await this.usersRepo.findOne({ where: { email } });
    if (user) {
      const passwordResetToken = nanoid(32);
      const passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
      await this.usersRepo.update(user.id, { passwordResetToken, passwordResetExpires });
      const resetUrl = `${this.config.get('app.url')}/auth/reset-password?token=${passwordResetToken}`;
      await this.mailService.sendPasswordReset(email, resetUrl);
    }
    return { message: 'If that email exists you will receive a reset link' };
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.usersRepo
      .createQueryBuilder('user')
      .where('user.passwordResetToken = :token', { token })
      .andWhere('user.passwordResetExpires > :now', { now: new Date() })
      .getOne();

    if (!user) throw new BadRequestException('Invalid or expired token');

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await this.usersRepo.update(user.id, {
      passwordHash,
      passwordResetToken: () => 'NULL',
      passwordResetExpires: () => 'NULL',
      refreshTokenHash: () => 'NULL',
    } as any);

    return { message: 'Password updated successfully' };
  }

  async logout(userId: string) {
    await this.usersRepo.update(userId, { refreshTokenHash: undefined });
    return { message: 'Logged out successfully' };
  }
}
