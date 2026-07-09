import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  Unique,
} from 'typeorm';
import { User } from '../users/user.entity';
import { Organization } from '../organizations/organization.entity';

export type OrgRole = 'owner' | 'admin' | 'member' | 'viewer';

@Entity('memberships')
@Unique(['userId', 'organizationId'])
export class Membership {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  userId: string;

  @Column()
  organizationId: string;

  @Column({ default: 'member' })
  role: OrgRole;

  @CreateDateColumn()
  joinedAt: Date;

  @ManyToOne(() => User, (u) => u.memberships, { onDelete: 'CASCADE' })
  user: User;

  @ManyToOne(() => Organization, (o) => o.memberships, { onDelete: 'CASCADE' })
  organization: Organization;
}
