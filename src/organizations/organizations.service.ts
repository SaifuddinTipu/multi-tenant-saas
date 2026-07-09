import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { nanoid } = require('nanoid');
import { Organization } from './organization.entity';
import { MembershipsService } from '../memberships/memberships.service';
import { CreateOrganizationDto } from './dto/create-organization.dto';
import { UpdateOrganizationDto } from './dto/update-organization.dto';

@Injectable()
export class OrganizationsService {
  constructor(
    @InjectRepository(Organization) private repo: Repository<Organization>,
    private membershipsService: MembershipsService,
    private eventEmitter: EventEmitter2,
  ) {}

  private generateSlug(name: string): string {
    const base = name
      .toLowerCase()
      .replace(/\s+/g, '-')
      .replace(/[^a-z0-9-]/g, '');
    return `${base}-${nanoid(6)}`;
  }

  async create(userId: string, dto: CreateOrganizationDto): Promise<Organization> {
    const slug = this.generateSlug(dto.name);
    const org = this.repo.create({ name: dto.name, slug, plan: 'starter', isActive: true });
    const saved = await this.repo.save(org);
    await this.membershipsService.create(userId, saved.id, 'owner');
    this.eventEmitter.emit('organization.created', { orgId: saved.id, userId });
    return saved;
  }

  async findById(id: string): Promise<Organization> {
    const org = await this.repo.findOne({ where: { id }, relations: { memberships: true } });
    if (!org) throw new NotFoundException('Organization not found');
    return org;
  }

  async findBySlug(slug: string): Promise<Organization | null> {
    return this.repo.findOne({ where: { slug } });
  }

  async findMine(userId: string) {
    return this.repo
      .createQueryBuilder('org')
      .innerJoin('org.memberships', 'm', 'm.userId = :userId', { userId })
      .addSelect(['m.role', 'm.joinedAt'])
      .where('org.isActive = true')
      .getMany();
  }

  async update(orgId: string, dto: UpdateOrganizationDto): Promise<Organization> {
    const org = await this.findById(orgId);
    if (dto.name) {
      org.name = dto.name;
      org.slug = this.generateSlug(dto.name);
    }
    return this.repo.save(org);
  }

  async delete(orgId: string): Promise<void> {
    await this.repo.update(orgId, { isActive: false });
  }

  async getStats(orgId: string) {
    const org = await this.findById(orgId);
    const memberCount = await this.membershipsService.countMembers(orgId);
    return {
      plan: org.plan,
      subscriptionStatus: org.subscriptionStatus,
      memberCount,
    };
  }
}
