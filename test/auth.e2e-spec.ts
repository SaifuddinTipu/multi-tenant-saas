import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ValidationPipe } from '@nestjs/common';
import { User } from '../src/users/user.entity';
import { Organization } from '../src/organizations/organization.entity';
import { Membership } from '../src/memberships/membership.entity';
import { Invitation } from '../src/invitations/invitation.entity';
import { ApiKey } from '../src/api-keys/api-key.entity';
import { AuditLog } from '../src/audit-logs/audit-log.entity';
import { AuthModule } from '../src/auth/auth.module';
import { MailService } from '../src/mail/mail.service';
import { MailModule } from '../src/mail/mail.module';

const mockMailService = { sendEmailVerification: jest.fn(), sendPasswordReset: jest.fn(), sendInvitation: jest.fn() };

async function createApp(): Promise<INestApplication> {
  const m = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        load: [() => ({
          app: { nodeEnv: 'test', port: 3001, url: 'http://localhost:3001' },
          jwt: { secret: 'test-secret', expiresIn: '15m', refreshSecret: 'test-refresh', refreshExpiresIn: '7d' },
          mail: { host: 'localhost', port: 587, user: '', pass: '', from: 'test@test.com' },
          invitation: { expiresHours: 72 },
          stripe: { secretKey: '', webhookSecret: '', prices: {} },
          redis: { host: 'localhost', port: 6379 },
          throttle: { ttl: 60, limit: 100 },
        })],
      }),
      TypeOrmModule.forRoot({
        type: 'better-sqlite3',
        database: ':memory:',
        entities: [User, Organization, Membership, Invitation, ApiKey, AuditLog],
        synchronize: true,
        dropSchema: true,
      }),
      EventEmitterModule.forRoot(),
      ScheduleModule.forRoot(),
      MailModule,
      AuthModule,
    ],
  })
    .overrideProvider(MailService)
    .useValue(mockMailService)
    .compile();

  const app = m.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}

describe('Auth (e2e)', () => {
  let app: INestApplication;

  beforeAll(async () => { app = await createApp(); });
  afterAll(async () => { await app.close(); });
  beforeEach(() => jest.clearAllMocks());

  const email = `test-${Date.now()}@example.com`;
  const password = 'Password123!';
  let verifyToken: string;

  it('POST /auth/register — creates user and sends verification email', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/register')
      .send({ email, password, firstName: 'Alice' })
      .expect(201);
    expect(res.body.message).toContain('verify');
    expect(mockMailService.sendEmailVerification).toHaveBeenCalledWith(
      email,
      expect.stringContaining('verify-email'),
    );
    const callArgs = mockMailService.sendEmailVerification.mock.calls[0][1] as string;
    verifyToken = new URL(callArgs).searchParams.get('token')!;
  });

  it('POST /auth/login — rejects unverified user with 403', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(403);
  });

  it('GET /auth/verify-email — verifies email and returns tokens', async () => {
    const res = await request(app.getHttpServer())
      .get(`/auth/verify-email?token=${verifyToken}`)
      .expect(200);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.refreshToken).toBeDefined();
  });

  it('POST /auth/login — rejects wrong password with 401', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password: 'wrongpassword' })
      .expect(401);
  });

  it('POST /auth/login — returns tokens for valid credentials', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email, password })
      .expect(201);
    expect(res.body.accessToken).toBeDefined();
    expect(res.body.user.email).toBe(email);
  });

  it('POST /auth/forgot-password — always returns success message', async () => {
    const res = await request(app.getHttpServer())
      .post('/auth/forgot-password')
      .send({ email: 'nonexistent@example.com' })
      .expect(201);
    expect(res.body.message).toContain('email');
  });
});
