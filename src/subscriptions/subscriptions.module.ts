import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Organization } from '../organizations/organization.entity';
import { Membership } from '../memberships/membership.entity';
import { SubscriptionsService } from './subscriptions.service';
import { SubscriptionsController } from './subscriptions.controller';
import { WebhooksController } from '../webhooks/webhooks.controller';

@Module({
  imports: [TypeOrmModule.forFeature([Organization, Membership])],
  providers: [SubscriptionsService],
  controllers: [SubscriptionsController, WebhooksController],
  exports: [SubscriptionsService],
})
export class SubscriptionsModule {}
