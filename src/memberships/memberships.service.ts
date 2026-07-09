import {
  Injectable,
  ForbiddenException,
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, DataSource } from 'typeorm';
import { Membership, OrgRole } from './membership.entity';

@Injectable()
export class MembershipsService {
  constructor(
    @InjectRepository(Membership) private repo: Repository<Membership>,
    private dataSource: DataSource,
  ) {}

  async findOne(userId: string, organizationId: string): Promise<Membership | null> {
    return this.repo.findOne({ where: { userId, organizationId } });
  }

  async findById(id: string): Promise<Membership | null> {
    return this.repo.findOne({ where: { id }, relations: { user: true } });
  }

  async countMembers(organizationId: string): Promise<number> {
    return this.repo.count({ where: { organizationId } });
  }

  async create(userId: string, organizationId: string, role: OrgRole): Promise<Membership> {
    const m = this.repo.create({ userId, organizationId, role });
    return this.repo.save(m);
  }

  async updateRole(
    orgId: string,
    targetMemberId: string,
    newRole: OrgRole,
    callerMembership: Membership,
  ): Promise<Membership> {
    const target = await this.repo.findOne({
      where: { id: targetMemberId, organizationId: orgId },
    });
    if (!target) throw new NotFoundException('Member not found');

    if (target.role === 'owner') throw new ForbiddenException('Cannot change the owner role');

    const callerRole = callerMembership.role;
    if (callerRole === 'admin' && (newRole === 'owner' || newRole === 'admin')) {
      throw new ForbiddenException('Admins cannot promote to admin or owner');
    }

    target.role = newRole;
    return this.repo.save(target);
  }

  async remove(
    orgId: string,
    targetMemberId: string,
    callerId: string,
    callerMembership: Membership,
  ): Promise<void> {
    const target = await this.repo.findOne({
      where: { id: targetMemberId, organizationId: orgId },
    });
    if (!target) throw new NotFoundException('Member not found');

    if (target.role === 'owner') {
      throw new ForbiddenException('Owner cannot be removed. Transfer ownership first.');
    }

    const isSelf = target.userId === callerId;
    const callerRole = callerMembership.role;

    if (!isSelf && callerRole !== 'owner' && callerRole !== 'admin') {
      throw new ForbiddenException('Insufficient permissions to remove this member');
    }

    await this.repo.delete(target.id);
  }

  async transferOwnership(orgId: string, currentOwnerId: string, newOwnerId: string) {
    const currentOwner = await this.repo.findOne({
      where: { userId: currentOwnerId, organizationId: orgId, role: 'owner' },
    });
    if (!currentOwner) throw new ForbiddenException('You are not the owner');

    const newOwnerMembership = await this.repo.findOne({
      where: { userId: newOwnerId, organizationId: orgId },
    });
    if (!newOwnerMembership) throw new BadRequestException('New owner must be an existing member');

    await this.dataSource.transaction(async (manager) => {
      await manager.update(Membership, currentOwner.id, { role: 'admin' });
      await manager.update(Membership, newOwnerMembership.id, { role: 'owner' });
    });

    return { message: 'Ownership transferred successfully' };
  }

  async getOrgMembers(organizationId: string) {
    return this.repo.find({
      where: { organizationId },
      relations: { user: true },
    });
  }
}
