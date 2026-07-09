import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';

import { User } from '../src/users/user.entity';
import { Organization } from '../src/organizations/organization.entity';
import { Membership } from '../src/memberships/membership.entity';
import { Invitation } from '../src/invitations/invitation.entity';
import { ApiKey } from '../src/api-keys/api-key.entity';
import { AuditLog } from '../src/audit-logs/audit-log.entity';

export const TEST_JWT_SECRET = 'test-jwt-secret';
export const TEST_REFRESH_SECRET = 'test-refresh-secret';

export async function createTestApp(extraModules: any[] = []): Promise<INestApplication> {
  const moduleFixture: TestingModule = await Test.createTestingModule({
    imports: [
      ConfigModule.forRoot({
        isGlobal: true,
        load: [() => ({
          app: { nodeEnv: 'test', port: 3001, url: 'http://localhost:3001' },
          db: {},
          redis: { host: 'localhost', port: 6379 },
          jwt: { secret: TEST_JWT_SECRET, expiresIn: '15m', refreshSecret: TEST_REFRESH_SECRET, refreshExpiresIn: '7d' },
          stripe: { secretKey: 'sk_test', webhookSecret: 'whsec_test', prices: { starter: 'p_s', pro: 'p_p', enterprise: 'p_e' } },
          mail: { host: 'localhost', port: 587, user: '', pass: '', from: 'test@test.com' },
          throttle: { ttl: 60, limit: 100 },
          invitation: { expiresHours: 72 },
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
      PassportModule,
      JwtModule.register({ secret: TEST_JWT_SECRET, signOptions: { expiresIn: '15m' } }),
      ...extraModules,
    ],
  }).compile();

  const app = moduleFixture.createNestApplication();
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  return app;
}
