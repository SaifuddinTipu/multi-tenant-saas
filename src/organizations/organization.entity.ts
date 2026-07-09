import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  OneToMany,
} from 'typeorm';
import { Membership } from '../memberships/membership.entity';
import { Invitation } from '../invitations/invitation.entity';
import { ApiKey } from '../api-keys/api-key.entity';
import { AuditLog } from '../audit-logs/audit-log.entity';

@Entity('organizations')
export class Organization {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  name: string;

  @Column({ unique: true })
  slug: string;

  @Column({ default: 'starter' })
  plan: string;

  @Column({ nullable: true })
  stripeCustomerId: string;

  @Column({ nullable: true })
  stripeSubscriptionId: string;

  @Column({ default: 'active' })
  subscriptionStatus: string;

  @Column({ default: true })
  isActive: boolean;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  @OneToMany(() => Membership, (m) => m.organization)
  memberships: Membership[];

  @OneToMany(() => Invitation, (i) => i.organization)
  invitations: Invitation[];

  @OneToMany(() => ApiKey, (k) => k.organization)
  apiKeys: ApiKey[];

  @OneToMany(() => AuditLog, (l) => l.organization)
  auditLogs: AuditLog[];
}
