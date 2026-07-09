import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { ConfigService } from '@nestjs/config';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { nanoid } = require('nanoid');
import { Invitation } from './invitation.entity';
import { MembershipsService } from '../memberships/memberships.service';
import { MailService } from '../mail/mail.service';
import { CreateInvitationDto } from './dto/create-invitation.dto';
import { User } from '../users/user.entity';
import { Organization } from '../organizations/organization.entity';

const PLAN_MEMBER_LIMITS: Record<string, number> = {
  starter: 5,
  pro: 25,
  enterprise: Infinity,
};

@Injectable()
export class InvitationsService {
  constructor(
    @InjectRepository(Invitation) private repo: Repository<Invitation>,
    private membershipsService: MembershipsService,
    private mailService: MailService,
    private config: ConfigService,
    private eventEmitter: EventEmitter2,
  ) {}

  async invite(org: Organization, invitedBy: User, dto: CreateInvitationDto) {
    const currentCount = await this.membershipsService.countMembers(org.id);
    const limit = PLAN_MEMBER_LIMITS[org.plan] ?? 5;
    if (currentCount >= limit) {
      throw new BadRequestException('Member limit reached for your plan');
    }

    const existing = await this.repo.findOne({
      where: {
        organizationId: org.id,
        email: dto.email,
        accepted: false,
        expiresAt: MoreThan(new Date()),
      },
    });
    if (existing) throw new BadRequestException('A pending invitation already exists for this email');

    const token = nanoid(32);
    const hours = this.config.get<number>('invitation.expiresHours') ?? 72;
    const expiresAt = new Date(Date.now() + hours * 60 * 60 * 1000);

    const invitation = this.repo.create({
      organizationId: org.id,
      email: dto.email,
      role: dto.role,
      token,
      expiresAt,
      invitedByUserId: invitedBy.id,
    });
    const saved = await this.repo.save(invitation);

    const acceptUrl = `${this.config.get('app.url')}/invitations/accept?token=${token}`;
    const inviterName = invitedBy.firstName
      ? `${invitedBy.firstName} ${invitedBy.lastName || ''}`.trim()
      : invitedBy.email;
    await this.mailService.sendInvitation(dto.email, org.name, inviterName, acceptUrl);
    this.eventEmitter.emit('invitation.created', { invitationId: saved.id });

    const { token: _t, ...result } = saved;
    return result;
  }

  async accept(token: string, user: User) {
    const invitation = await this.repo.findOne({
      where: { token, accepted: false, expiresAt: MoreThan(new Date()) },
    });
    if (!invitation) throw new BadRequestException('Invalid or expired invitation');

    if (invitation.email.toLowerCase() !== user.email.toLowerCase()) {
      throw new ForbiddenException('This invitation was sent to a different email address');
    }

    const existing = await this.membershipsService.findOne(user.id, invitation.organizationId);
    if (existing) throw new BadRequestException('You are already a member of this organization');

    const membership = await this.membershipsService.create(
      user.id,
      invitation.organizationId,
      invitation.role as any,
    );

    invitation.accepted = true;
    await this.repo.save(invitation);
    this.eventEmitter.emit('member.joined', { userId: user.id, orgId: invitation.organizationId });

    return membership;
  }

  async listPending(orgId: string) {
    return this.repo.find({
      where: { organizationId: orgId, accepted: false, expiresAt: MoreThan(new Date()) },
      order: { createdAt: 'DESC' },
    });
  }

  async revoke(orgId: string, invitationId: string) {
    const invitation = await this.repo.findOne({
      where: { id: invitationId, organizationId: orgId },
    });
    if (!invitation) throw new NotFoundException('Invitation not found');
    if (invitation.accepted) throw new BadRequestException('Invitation already accepted');
    await this.repo.delete(invitationId);
    return { message: 'Invitation revoked' };
  }
}
