import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, MoreThan, LessThan } from 'typeorm';
import { Cron } from '@nestjs/schedule';
import { AuditLog } from './audit-log.entity';
import { Organization } from '../organizations/organization.entity';

const PLAN_RETENTION_DAYS: Record<string, number> = {
  starter: 7,
  pro: 90,
  enterprise: 365,
};

export interface LogDto {
  organizationId: string;
  actorId?: string;
  action: string;
  targetId?: string;
  targetType?: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
}

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog) private repo: Repository<AuditLog>,
    @InjectRepository(Organization) private orgsRepo: Repository<Organization>,
  ) {}

  async log(dto: LogDto): Promise<AuditLog> {
    const entry = this.repo.create({ ...dto, ipAddress: dto.ipAddress || 'unknown' });
    return this.repo.save(entry);
  }

  async findAll(
    orgId: string,
    query: { page?: number; limit?: number; action?: string; actorId?: string; from?: string; to?: string },
  ) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const skip = (page - 1) * limit;

    const qb = this.repo
      .createQueryBuilder('log')
      .where('log.organizationId = :orgId', { orgId })
      .orderBy('log.createdAt', 'DESC')
      .skip(skip)
      .take(limit);

    if (query.action) qb.andWhere('log.action = :action', { action: query.action });
    if (query.actorId) qb.andWhere('log.actorId = :actorId', { actorId: query.actorId });
    if (query.from) qb.andWhere('log.createdAt >= :from', { from: new Date(query.from) });
    if (query.to) qb.andWhere('log.createdAt <= :to', { to: new Date(query.to) });

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, limit };
  }

  @Cron('0 3 * * *')
  async purgeOldLogs() {
    const orgs = await this.orgsRepo.find({ where: { isActive: true } });
    for (const org of orgs) {
      const days = PLAN_RETENTION_DAYS[org.plan] ?? 7;
      const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
      await this.repo.delete({
        organizationId: org.id,
        createdAt: LessThan(cutoff),
      } as any);
    }
  }
}
