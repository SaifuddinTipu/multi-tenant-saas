import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
} from 'typeorm';
import { Organization } from '../organizations/organization.entity';
@Entity('invitations')
export class Invitation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column()
  organizationId: string;

  @Column()
  email: string;

  @Column()
  role: string;

  @Column({ unique: true })
  token: string;

  @Column()
  expiresAt: Date;

  @Column({ default: false })
  accepted: boolean;

  @Column({ nullable: true })
  invitedByUserId: string;

  @CreateDateColumn()
  createdAt: Date;

  @ManyToOne(() => Organization, (o) => o.invitations, { onDelete: 'CASCADE' })
  organization: Organization;
}
