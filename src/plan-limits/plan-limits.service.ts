import { Injectable, HttpException, HttpStatus } from '@nestjs/common';

export const PLAN_LIMITS = {
  starter:    { members: 5,        apiKeys: 3,        auditLogRetentionDays: 7 },
  pro:        { members: 25,       apiKeys: 20,       auditLogRetentionDays: 90 },
  enterprise: { members: Infinity, apiKeys: Infinity, auditLogRetentionDays: 365 },
} as const;

@Injectable()
export class PlanLimitsService {
  getLimits(plan: string) {
    return PLAN_LIMITS[plan] ?? PLAN_LIMITS.starter;
  }

  checkMemberLimit(plan: string, currentCount: number) {
    const limit = this.getLimits(plan).members;
    if (currentCount >= limit) {
      throw new HttpException(
        `Member limit reached for ${plan} plan. Upgrade to add more members.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  checkApiKeyLimit(plan: string, currentCount: number) {
    const limit = this.getLimits(plan).apiKeys;
    if (currentCount >= limit) {
      throw new HttpException(
        `API key limit reached for ${plan} plan. Upgrade to add more API keys.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }
}
