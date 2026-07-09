import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ConfigService } from '@nestjs/config';
import Stripe from 'stripe';
import { Organization } from '../organizations/organization.entity';
import { Membership } from '../memberships/membership.entity';

@Injectable()
export class SubscriptionsService {
  private readonly logger = new Logger(SubscriptionsService.name);
  private stripe: Stripe;

  constructor(
    @InjectRepository(Organization) private orgsRepo: Repository<Organization>,
    @InjectRepository(Membership) private membershipsRepo: Repository<Membership>,
    private config: ConfigService,
  ) {
    this.stripe = new Stripe(config.get('stripe.secretKey') || 'sk_test_placeholder', {
      apiVersion: '2026-06-24.dahlia',
    });
  }

  private planFromPriceId(priceId: string): string {
    const prices = this.config.get<Record<string, string>>('stripe.prices') ?? {};
    for (const [plan, pid] of Object.entries(prices)) {
      if (pid === priceId) return plan;
    }
    return 'starter';
  }

  async createCheckoutSession(orgId: string, plan: 'pro' | 'enterprise', userId: string) {
    const org = await this.orgsRepo.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organization not found');

    const ownerMembership = await this.membershipsRepo.findOne({
      where: { organizationId: orgId, role: 'owner' },
      relations: { user: true },
    });

    if (!org.stripeCustomerId) {
      const customer = await this.stripe.customers.create({
        email: ownerMembership?.user?.email || '',
        name: org.name,
        metadata: { orgId: org.id },
      });
      org.stripeCustomerId = customer.id;
      await this.orgsRepo.save(org);
    }

    const priceId = this.config.get(`stripe.prices.${plan}`);
    const appUrl = this.config.get('app.url');

    const session = await this.stripe.checkout.sessions.create({
      customer: org.stripeCustomerId,
      mode: 'subscription',
      line_items: [{ price: priceId, quantity: 1 }],
      success_url: `${appUrl}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${appUrl}/billing/cancel`,
      metadata: { orgId: org.id },
    });

    return { url: session.url };
  }

  async createPortalSession(orgId: string) {
    const org = await this.orgsRepo.findOne({ where: { id: orgId } });
    if (!org || !org.stripeCustomerId) throw new NotFoundException('No billing info found');

    const session = await this.stripe.billingPortal.sessions.create({
      customer: org.stripeCustomerId,
      return_url: `${this.config.get('app.url')}/settings/billing`,
    });

    return { url: session.url };
  }

  async getSubscription(orgId: string) {
    const org = await this.orgsRepo.findOne({ where: { id: orgId } });
    if (!org) throw new NotFoundException('Organization not found');
    return {
      plan: org.plan,
      subscriptionStatus: org.subscriptionStatus,
      stripeSubscriptionId: org.stripeSubscriptionId,
    };
  }

  async handleWebhook(payload: Buffer, signature: string) {
    const webhookSecret = this.config.get<string>('stripe.webhookSecret');
    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret as string);
    } catch (err) {
      this.logger.error(`Webhook signature verification failed: ${err.message}`);
      throw err;
    }

    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object as Stripe.Checkout.Session;
        const orgId = session.metadata?.orgId;
        if (orgId && session.subscription) {
          const sub = await this.stripe.subscriptions.retrieve(session.subscription as string);
          const priceId = sub.items.data[0]?.price?.id;
          const plan = this.planFromPriceId(priceId);
          await this.orgsRepo.update(orgId, {
            stripeSubscriptionId: session.subscription as string,
            plan,
            subscriptionStatus: 'active',
          });
        }
        break;
      }
      case 'customer.subscription.updated': {
        const sub = event.data.object as Stripe.Subscription;
        const org = await this.orgsRepo.findOne({ where: { stripeSubscriptionId: sub.id } });
        if (org) {
          const priceId = sub.items.data[0]?.price?.id;
          await this.orgsRepo.update(org.id, {
            plan: this.planFromPriceId(priceId),
            subscriptionStatus: sub.status,
          });
        }
        break;
      }
      case 'customer.subscription.deleted': {
        const sub = event.data.object as Stripe.Subscription;
        const org = await this.orgsRepo.findOne({ where: { stripeSubscriptionId: sub.id } });
        if (org) {
          await this.orgsRepo.update(org.id, { plan: 'starter', subscriptionStatus: 'canceled' });
        }
        break;
      }
      case 'invoice.payment_failed': {
        const invoice = event.data.object as any;
        const subscriptionId = invoice.subscription as string | undefined;
        if (subscriptionId) {
          const org = await this.orgsRepo.findOne({
            where: { stripeSubscriptionId: subscriptionId },
          });
          if (org) await this.orgsRepo.update(org.id, { subscriptionStatus: 'past_due' });
        }
        break;
      }
    }

    return { received: true };
  }
}
