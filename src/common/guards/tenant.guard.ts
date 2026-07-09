import {
  Injectable,
  CanActivate,
  ExecutionContext,
  BadRequestException,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { Organization } from '../../organizations/organization.entity';
import { Membership } from '../../memberships/membership.entity';

@Injectable()
export class TenantGuard implements CanActivate {
  constructor(private dataSource: DataSource) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest();
    const slug = req.params.slug || req.headers['x-org-slug'];
    if (!slug) throw new BadRequestException('Organization slug required');

    const orgsRepo = this.dataSource.getRepository(Organization);
    const membershipsRepo = this.dataSource.getRepository(Membership);

    const org = await orgsRepo.findOne({ where: { slug } });
    if (!org || !org.isActive) throw new NotFoundException('Organization not found');

    const membership = await membershipsRepo.findOne({
      where: { userId: req.user.id, organizationId: org.id },
    });
    if (!membership) throw new ForbiddenException('Not a member of this organization');

    req.organization = org;
    req.membership = membership;
    return true;
  }
}
