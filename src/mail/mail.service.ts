import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter;
  private initialized = false;

  constructor(private config: ConfigService) {}

  private async getTransporter(): Promise<nodemailer.Transporter> {
    if (this.initialized) return this.transporter;

    const user = this.config.get<string>('mail.user');
    const pass = this.config.get<string>('mail.pass');

    if (!user || !pass) {
      const testAccount = await nodemailer.createTestAccount();
      this.transporter = nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
      this.logger.log(`Ethereal test account: ${testAccount.user}`);
    } else {
      this.transporter = nodemailer.createTransport({
        host: this.config.get('mail.host'),
        port: this.config.get<number>('mail.port'),
        auth: { user, pass },
      });
    }

    this.initialized = true;
    return this.transporter;
  }

  private async send(to: string, subject: string, html: string) {
    const transporter = await this.getTransporter();
    const from = this.config.get<string>('mail.from');
    const info = await transporter.sendMail({ from, to, subject, html });
    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) this.logger.log(`Email preview: ${preview}`);
  }

  async sendEmailVerification(email: string, verifyUrl: string) {
    await this.send(
      email,
      'Verify your email',
      `<h2>Welcome!</h2><p>Click <a href="${verifyUrl}">here</a> to verify your email address.</p><p>Link: ${verifyUrl}</p>`,
    );
  }

  async sendPasswordReset(email: string, resetUrl: string) {
    await this.send(
      email,
      'Reset your password',
      `<h2>Password Reset</h2><p>Click <a href="${resetUrl}">here</a> to reset your password. This link expires in 1 hour.</p><p>If you did not request this, ignore this email.</p>`,
    );
  }

  async sendInvitation(
    email: string,
    orgName: string,
    inviterName: string,
    acceptUrl: string,
  ) {
    await this.send(
      email,
      `You've been invited to join ${orgName}`,
      `<h2>Organization Invitation</h2><p>${inviterName} has invited you to join <strong>${orgName}</strong>.</p><p>Click <a href="${acceptUrl}">here</a> to accept the invitation.</p><p>This invitation expires in 72 hours.</p>`,
    );
  }
}
