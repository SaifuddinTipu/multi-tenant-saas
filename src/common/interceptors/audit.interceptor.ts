import {
  Injectable,
  NestInterceptor,
  ExecutionContext,
  CallHandler,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable, tap } from 'rxjs';
import { AUDIT_KEY } from '../decorators/audit.decorator';
import { AuditLogsService } from '../../audit-logs/audit-logs.service';

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private reflector: Reflector,
    private auditLogsService: AuditLogsService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<any> {
    const auditMeta = this.reflector.getAllAndOverride<{ action: string; targetType?: string }>(
      AUDIT_KEY,
      [context.getHandler(), context.getClass()],
    );

    return next.handle().pipe(
      tap(() => {
        if (!auditMeta) return;
        const req = context.switchToHttp().getRequest();
        const org = req.organization;
        if (!org) return;

        this.auditLogsService.log({
          organizationId: org.id,
          actorId: req.user?.id,
          action: auditMeta.action,
          targetType: auditMeta.targetType,
          metadata: { method: req.method, path: req.path },
          ipAddress: req.ip,
        }).catch(() => {});
      }),
    );
  }
}
