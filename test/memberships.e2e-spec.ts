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

describe('Memberships (e2e)', () => {
  let app: INestApplication;
  let ownerToken: string;
  let memberToken: string;
  let orgSlug: string;
  let memberMembershipId: string;

  beforeAll(async () => {
    app = await createApp();
    const usersRepo: Repository<User> = app.get(getRepositoryToken(User));
    const membershipsRepo: Repository<Membership> = app.get(getRepositoryToken(Membership));

    // Create owner
    const ownerEmail = `owner-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email: ownerEmail, password: 'Password123!' });
    const owner = await usersRepo.findOne({ where: { email: ownerEmail } });
    await usersRepo.update(owner!.id, { emailVerified: true });
    const ownerLogin = await request(app.getHttpServer()).post('/auth/login').send({ email: ownerEmail, password: 'Password123!' });
    ownerToken = ownerLogin.body.accessToken;

    // Create org
    const orgRes = await request(app.getHttpServer()).post('/organizations').set('Authorization', `Bearer ${ownerToken}`).send({ name: 'Membership Test Org' });
    orgSlug = orgRes.body.slug;

    // Create member
    const memberEmail = `member-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email: memberEmail, password: 'Password123!' });
    const member = await usersRepo.findOne({ where: { email: memberEmail } });
    await usersRepo.update(member!.id, { emailVerified: true });
    const memberLogin = await request(app.getHttpServer()).post('/auth/login').send({ email: memberEmail, password: 'Password123!' });
    memberToken = memberLogin.body.accessToken;

    // Manually add member to org
    const orgRepo: Repository<Organization> = app.get(getRepositoryToken(Organization));
    const org = await orgRepo.findOne({ where: { slug: orgSlug } });
    const membership = membershipsRepo.create({ userId: member!.id, organizationId: org!.id, role: 'member' });
    const saved = await membershipsRepo.save(membership);
    memberMembershipId = saved.id;
  });

  afterAll(async () => { await app.close(); });

  it('PATCH /:slug/members/:id/role — owner can update member role', async () => {
    const res = await request(app.getHttpServer())
      .patch(`/organizations/${orgSlug}/members/${memberMembershipId}/role`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'admin' })
      .expect(200);
    expect(res.body.role).toBe('admin');
  });

  it('PATCH /:slug/members/:id/role — member cannot change roles (403)', async () => {
    // First reset back to member
    await request(app.getHttpServer())
      .patch(`/organizations/${orgSlug}/members/${memberMembershipId}/role`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ role: 'member' });

    await request(app.getHttpServer())
      .patch(`/organizations/${orgSlug}/members/${memberMembershipId}/role`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ role: 'admin' })
      .expect(403);
  });

  it('DELETE /:slug/members/:id — owner can remove member', async () => {
    await request(app.getHttpServer())
      .delete(`/organizations/${orgSlug}/members/${memberMembershipId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
  });

  it('POST /:slug/members/transfer-ownership — owner can transfer ownership', async () => {
    const usersRepo: Repository<User> = app.get(getRepositoryToken(User));
    const membershipsRepo: Repository<Membership> = app.get(getRepositoryToken(Membership));
    const orgRepo: Repository<Organization> = app.get(getRepositoryToken(Organization));

    const newOwnerEmail = `newowner-${Date.now()}@example.com`;
    await request(app.getHttpServer()).post('/auth/register').send({ email: newOwnerEmail, password: 'Password123!' });
    const newOwner = await usersRepo.findOne({ where: { email: newOwnerEmail } });
    await usersRepo.update(newOwner!.id, { emailVerified: true });
    const org = await orgRepo.findOne({ where: { slug: orgSlug } });
    await membershipsRepo.save(membershipsRepo.create({ userId: newOwner!.id, organizationId: org!.id, role: 'member' }));

    const res = await request(app.getHttpServer())
      .post(`/organizations/${orgSlug}/members/transfer-ownership`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ newOwnerId: newOwner!.id })
      .expect(201);
    expect(res.body.message).toContain('transferred');
  });
});
