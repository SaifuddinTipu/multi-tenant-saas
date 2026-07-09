import { Injectable, CanActivate, ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ROLES_KEY } from '../decorators/roles.decorator';
import { OrgRole } from '../../memberships/membership.entity';

const ROLE_HIERARCHY: OrgRole[] = ['viewer', 'member', 'admin', 'owner'];

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoles = this.reflector.getAllAndOverride<OrgRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const request = context.switchToHttp().getRequest();
    const membership = request.membership;
    if (!membership) throw new ForbiddenException('No organization membership found');

    const memberRoleIndex = ROLE_HIERARCHY.indexOf(membership.role);
    const hasRole = requiredRoles.some(
      (role) => memberRoleIndex >= ROLE_HIERARCHY.indexOf(role),
    );

    if (!hasRole) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
