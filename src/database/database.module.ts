import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { User } from '../users/user.entity';
import { Organization } from '../organizations/organization.entity';
import { Membership } from '../memberships/membership.entity';
import { Invitation } from '../invitations/invitation.entity';
import { ApiKey } from '../api-keys/api-key.entity';
import { AuditLog } from '../audit-logs/audit-log.entity';

@Module({
  imports: [
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'postgres',
        host: config.get('db.host'),
        port: config.get<number>('db.port'),
        username: config.get('db.username'),
        password: config.get('db.password'),
        database: config.get('db.database'),
        entities: [User, Organization, Membership, Invitation, ApiKey, AuditLog],
        synchronize: config.get('app.nodeEnv') !== 'production',
        logging: config.get('app.nodeEnv') === 'development',
      }),
    }),
  ],
})
export class DatabaseModule {}
