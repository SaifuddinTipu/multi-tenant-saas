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
import { User } from '../src/users/user.entity';
import { Organization } from '../src/organizations/organization.entity';
import { Membership } from '../src/memberships/membership.entity';
import { Invitation } from '../src/invitations/invitation.entity';
import { ApiKey } from '../src/api-keys/api-key.entity';
import { AuditLog } from '../src/audit-logs/audit-log.entity';
import { AuthModule } from '../src/auth/auth.module';
import { OrganizationsModule } from '../src/organizations/organizations.module';
import { MembershipsModule } from '../src/memberships/memberships.module';
import { ApiKeysModule } from '../src/api-keys/api-keys.module';
import { AuditLogsModule } from '../src/audit-logs/audit-logs.module';
import { MailService } from '../src/mail/mail.service';
import { MailModule } from '../src/mail/mail.module';
import { CommonModule } from '../src/common/common.module';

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
      CommonModule,
      AuthModule,
      OrganizationsModule,
      MembershipsModule,
      ApiKeysModule,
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

describe('API Keys (e2e)', () => {
  let app: INestApplication;
  let token: string;
  let orgSlug: string;
  let keyId: string;
  let rawKey: string;

  beforeAll(async () => {
    app = await createApp();
    const email = `apikey-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email, password: 'Password123!' });
    const usersRepo: Repository<User> = app.get(getRepositoryToken(User));
    const user = await usersRepo.findOne({ where: { email } });
    await usersRepo.update(user!.id, { emailVerified: true });
    const loginRes = await request(app.getHttpServer()).post('/auth/login').send({ email, password: 'Password123!' });
    token = loginRes.body.accessToken;
    const orgRes = await request(app.getHttpServer()).post('/organizations').set('Authorization', `Bearer ${token}`).send({ name: 'Key Test Org' });
    orgSlug = orgRes.body.slug;
  });

  afterAll(async () => { await app.close(); });

  it('POST /organizations/:slug/api-keys — creates key and returns rawKey once', async () => {
    const res = await request(app.getHttpServer())
      .post(`/organizations/${orgSlug}/api-keys`)
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'CI Key' })
      .expect(201);
    expect(res.body.rawKey).toBeDefined();
    expect(res.body.rawKey).toMatch(/^saas_/);
    keyId = res.body.id;
    rawKey = res.body.rawKey;
  });

  it('GET /organizations/:slug/api-keys — does not expose rawKey', async () => {
    const res = await request(app.getHttpServer())
      .get(`/organizations/${orgSlug}/api-keys`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    expect(Array.isArray(res.body)).toBe(true);
    expect(res.body[0].rawKey).toBeUndefined();
    expect(res.body[0].keyPrefix).toBeDefined();
  });

  it('DELETE /organizations/:slug/api-keys/:keyId — revokes key', async () => {
    await request(app.getHttpServer())
      .delete(`/organizations/${orgSlug}/api-keys/${keyId}`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200);
    const listRes = await request(app.getHttpServer())
      .get(`/organizations/${orgSlug}/api-keys`)
      .set('Authorization', `Bearer ${token}`);
    const key = listRes.body.find((k: any) => k.id === keyId);
    expect(key?.isActive).toBe(false);
  });
});
