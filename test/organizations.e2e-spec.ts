import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { Test } from '@nestjs/testing';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { ValidationPipe } from '@nestjs/common';
import { getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { JwtService } from '@nestjs/jwt';
import { User } from '../src/users/user.entity';
import { Organization } from '../src/organizations/organization.entity';
import { Membership } from '../src/memberships/membership.entity';
import { Invitation } from '../src/invitations/invitation.entity';
import { ApiKey } from '../src/api-keys/api-key.entity';
import { AuditLog } from '../src/audit-logs/audit-log.entity';
import { AuthModule } from '../src/auth/auth.module';
import { OrganizationsModule } from '../src/organizations/organizations.module';
import { MembershipsModule } from '../src/memberships/memberships.module';
import { AuditLogsModule } from '../src/audit-logs/audit-logs.module';
import { MailService } from '../src/mail/mail.service';
import { MailModule } from '../src/mail/mail.module';
import { CommonModule } from '../src/common/common.module';

const mockMailService = { sendEmailVerification: jest.fn(), sendPasswordReset: jest.fn(), sendInvitation: jest.fn() };

const JWT_SECRET = 'test-secret';

async function createApp(): Promise<INestApplication> {
  const m = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        load: [() => ({
          app: { nodeEnv: 'test', port: 3001, url: 'http://localhost:3001' },
          jwt: { secret: JWT_SECRET, expiresIn: '15m', refreshSecret: 'test-refresh', refreshExpiresIn: '7d' },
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
      CommonModule,
      AuthModule,
      OrganizationsModule,
      MembershipsModule,
      AuditLogsModule,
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

describe('Organizations (e2e)', () => {
  let app: INestApplication;
  let accessToken: string;
  let orgSlug: string;

  beforeAll(async () => {
    app = await createApp();

    // register + verify + login
    const email = `org-test-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email, password: 'Password123!' });

    const usersRepo: Repository<User> = app.get(getRepositoryToken(User));
    const user = await usersRepo.findOne({ where: { email } });
    await usersRepo.update(user!.id, { emailVerified: true });

    const loginRes = await request(app.getHttpServer()).post('/auth/login').send({ email, password: 'Password123!' });
    accessToken = loginRes.body.accessToken;
  });

  afterAll(async () => { await app.close(); });

  it('POST /organizations — creates org and makes caller owner', async () => {
    const res = await request(app.getHttpServer())
      .post('/organizations')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ name: 'Acme Corp' })
      .expect(201);
    expect(res.body.slug).toBeDefined();
    orgSlug = res.body.slug;
  });

  it('GET /organizations/mine — returns caller orgs', async () => {
    const res = await request(app.getHttpServer())
      .get('/organizations/mine')
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('GET /organizations/:slug — returns org', async () => {
    const res = await request(app.getHttpServer())
      .get(`/organizations/${orgSlug}`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(res.body.slug).toBe(orgSlug);
  });

  it('PATCH /organizations/:slug — non-admin gets 403', async () => {
    // Register a second user who is NOT a member
    const email2 = `org-test2-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email: email2, password: 'Password123!' });
    const usersRepo: Repository<User> = app.get(getRepositoryToken(User));
    const u2 = await usersRepo.findOne({ where: { email: email2 } });
    await usersRepo.update(u2!.id, { emailVerified: true });
    const loginRes2 = await request(app.getHttpServer()).post('/auth/login').send({ email: email2, password: 'Password123!' });
    const token2 = loginRes2.body.accessToken;

    await request(app.getHttpServer())
      .patch(`/organizations/${orgSlug}`)
      .set('Authorization', `Bearer ${token2}`)
      .send({ name: 'Hacked' })
      .expect(403);
  });

  it('GET /organizations/:slug/members — returns member list', async () => {
    const res = await request(app.getHttpServer())
      .get(`/organizations/${orgSlug}/members`)
      .set('Authorization', `Bearer ${accessToken}`)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].role).toBe('owner');
  });
});
