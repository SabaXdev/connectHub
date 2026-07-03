# Memory — ConnectHub Phase 1 Architecture

Last updated: 2026-07-02

## What was built

Nothing in code yet. This session was architecture-only (0-to-1 planning). The workspace is greenfield — only agent skills exist under `.agents/skills/`. No NestJS, Angular, Docker, or Prisma scaffold has been created.

A full Phase 1 MVP blueprint was designed and agreed upon covering: system topology, PostgreSQL schema, RabbitMQ event strategy, NgRx state tree, and a 3-phase implementation plan (A: Foundation, B: Social graph + content, C: Feed + search + hardening).

## Decisions made

**Stack (locked):**
- Frontend: Angular 19+, NgRx
- Backend: NestJS modular monolith (decoupled for future extraction)
- Database: PostgreSQL via Prisma
- Cache/Real-time prep: Redis (feed cache, rate limiting, future WS pub/sub)
- Message broker: RabbitMQ (async indexing, cache invalidation)
- Search: Elasticsearch (profiles, posts)
- Infra: Docker Compose (local), AWS S3 (media — Phase 1 URL field only)
- CI/CD: GitHub Actions

**Architecture decisions:**
- Feed model: Pull (SQL join on read) + Redis page cache (90s TTL). No fan-out-on-write for MVP.
- Event publishing: Fire-and-forget after Prisma commit; accept rare event loss; API retry on RMQ failure. No transactional outbox for MVP.
- JWT: Short-lived access token in NgRx memory (~15 min) + refresh token in httpOnly/Secure/SameSite=Strict cookie. Silent refresh on page load.
- ORM: Prisma (confirmed)
- Feed scope: Follow-based home timeline (posts from followed users + own posts), chronological. Not a global public firehose.
- Follow model: Asymmetric (Twitter-style), not mutual LinkedIn connections.
- User/Profile: Separate tables, 1:1 relationship.
- Post visibility: PUBLIC only enforced in MVP; FOLLOWERS_ONLY enum reserved.
- Phase 1 posts: Text-only. Avatar is URL string; S3 upload flow deferred.
- WebSocket real-time feed: Deferred. REST + manual refresh for MVP.
- Single NestJS process runs API + RabbitMQ consumers (modular monolith).

**NestJS modules planned:**
AuthModule, UsersModule, ProfilesModule, SocialGraphModule, PostsModule, EngagementModule, FeedModule, SearchModule, EventsModule, InfrastructureModule

**RabbitMQ topology:**
- Exchange: `connecthub.events` (topic, durable)
- Queues: `search.indexing`, `feed.cache`, `notifications` (log-only stub)
- DLX: `connecthub.events.dlx` → `connecthub.events.dlq`
- Core events: `post.created`, `user.followed` with standard DomainEvent envelope

## Problems solved

No implementation problems this session — pure architecture alignment. Key ambiguity resolved: "Global Feed" means follow-based home timeline, not site-wide public timeline.

## Current state

- Blueprint is finalized and decisions are locked.
- No code, no Docker Compose, no repo scaffold.
- Developer ran `/remember save` at end of architect session.
- Implementation has NOT started — awaiting explicit go-ahead to begin Phase A.

## Next session starts with

Run `/remember restore`, confirm memory is accurate, then begin **Phase A — Foundation**:

1. Repo scaffold (monorepo or `apps/api` + `apps/web`)
2. Docker Compose: PostgreSQL, Redis, RabbitMQ, Elasticsearch
3. NestJS bootstrap: ConfigModule, PrismaModule, health checks, ValidationPipe
4. Prisma schema: User, Profile, RefreshToken + initial migration
5. AuthModule: register, login, refresh (cookie), logout, JWT guard
6. Angular bootstrap: routing, auth interceptor (`withCredentials`), auth NgRx slice
7. GitHub Actions: lint, unit tests, Docker build smoke test

**Exit gate for Phase A:** Register → login → edit profile → session survives page refresh.

## Open questions

- Monorepo tool choice (Nx vs separate apps) — not decided; pick during Phase A scaffold.
- Exact rate limit thresholds (posts/follows per minute) — tunable defaults, not blocking.
- Email verification and password reset — explicitly deferred to Phase 2.
- Hashtag parsing/indexing — deferred; ES indexes plain content for MVP.
