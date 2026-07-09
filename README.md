# Multi-Tenant SaaS API

![NestJS](https://img.shields.io/badge/NestJS-E0234E?style=flat&logo=nestjs&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?style=flat&logo=postgresql&logoColor=white)
![TypeORM](https://img.shields.io/badge/TypeORM-FE0902?style=flat)
![Stripe](https://img.shields.io/badge/Stripe-008CDD?style=flat&logo=stripe&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-DC382D?style=flat&logo=redis&logoColor=white)
![Jest](https://img.shields.io/badge/Jest-C21325?style=flat&logo=jest&logoColor=white)

Production-grade multi-tenant SaaS backend with row-level tenancy, invitation flows, role-based access control, API key authentication, Stripe billing, and audit logging.

## Features

- **JWT Auth** — access + refresh token rotation, email verification, password reset
- **Multi-Tenancy** — every resource scoped to an organization via `TenantGuard`
- **RBAC** — 4-tier role hierarchy: `owner > admin > member > viewer`
- **Invitations** — token-via-email-only, 72-hour expiry, per-plan member limits
- **Hashed API Keys** — `saas_` prefixed keys shown once, bcrypt-hashed at rest
- **Stripe Billing** — checkout sessions, billing portal, webhook handler for plan sync
- **Audit Logging** — every write action logged with actor, IP, and metadata; per-plan retention (7/90/365 days)
- **Plan Limits** — HTTP 402 on member/API key overage; nightly retention cron

## Architecture

```
organizations (slug-routed)
├── memberships  (owner | admin | member | viewer)
├── invitations  (token sent via email, not in response)
├── api-keys     (hashed, rawKey returned once on create)
├── subscriptions (Stripe checkout + portal)
└── audit-logs   (append-only, paginated, TTL by plan)
```

## Endpoints

Full interactive docs available at `/api/docs` (Swagger UI with Bearer + API key auth).

| Group | Key Routes |
|-------|-----------|
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/refresh` · `POST /auth/logout` |
| Organizations | `POST /organizations` · `GET /organizations/mine` · `GET /organizations/:slug` |
| Members | `GET /organizations/:slug/members` · `PATCH .../role` · `POST .../transfer-ownership` |
| Invitations | `POST /organizations/:slug/invitations` · `POST /invitations/accept` |
| API Keys | `POST /organizations/:slug/api-keys` · `DELETE .../api-keys/:keyId` |
| Subscriptions | `POST .../subscriptions/checkout` · `POST .../subscriptions/portal` |
| Audit Logs | `GET /organizations/:slug/audit-logs` |
| Webhooks | `POST /webhooks/stripe` |

## Local Development

```bash
cp .env.example .env
# Edit .env with your values
docker-compose up -d
npm install
npm run start:dev
```

App: http://localhost:3000  
Swagger: http://localhost:3000/api/docs

## Tests

```bash
npm run test:e2e
```

18 integration tests across auth, organizations, memberships, and API keys using SQLite in-memory.

## Deploy

**Backend → Railway:**
```bash
npm install -g @railway/cli
railway login
railway up
```

Set env vars on Railway after deploy:
```bash
railway variables set DB_HOST=... DB_PASSWORD=... JWT_SECRET=... STRIPE_SECRET_KEY=...
```

## Plan Limits

| Feature | Starter | Pro | Enterprise |
|---------|---------|-----|-----------|
| Members | 5 | 25 | Unlimited |
| API Keys | 3 | 20 | Unlimited |
| Audit Log Retention | 7 days | 90 days | 365 days |

Exceeding limits returns HTTP 402 with an upgrade prompt.
