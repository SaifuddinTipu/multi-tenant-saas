import { Controller, Post, Get, Body, UseGuards, Request } from '@nestjs/common';
import { ApiTags, ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { TenantGuard } from '../common/guards/tenant.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentOrg } from '../common/decorators/current-org.decorator';
import { SubscriptionsService } from './subscriptions.service';
import { Organization } from '../organizations/organization.entity';

class CheckoutDto {
  @ApiProperty({ enum: ['pro', 'enterprise'] })
  @IsIn(['pro', 'enterprise'])
  plan: 'pro' | 'enterprise';
}

@ApiTags('subscriptions')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, TenantGuard, RolesGuard)
@Controller('organizations/:slug/subscriptions')
export class SubscriptionsController {
  constructor(private subscriptionsService: SubscriptionsService) {}

  @Post('checkout')
  @Roles('owner')
  @ApiOperation({ summary: 'Create Stripe checkout session' })
  checkout(
    @CurrentOrg() org: Organization,
    @Body() dto: CheckoutDto,
    @Request() req,
  ) {
    return this.subscriptionsService.createCheckoutSession(org.id, dto.plan, req.user.id);
  }

  @Post('portal')
  @Roles('owner')
  @ApiOperation({ summary: 'Create Stripe billing portal session' })
  portal(@CurrentOrg() org: Organization) {
    return this.subscriptionsService.createPortalSession(org.id);
  }

  @Get()
  @Roles('admin')
  @ApiOperation({ summary: 'Get subscription info' })
  getSubscription(@CurrentOrg() org: Organization) {
    return this.subscriptionsService.getSubscription(org.id);
  }
}
