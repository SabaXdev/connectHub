# Memory — ConnectHub Phase A Foundation

Last updated: 2026-07-04

## What was built

**Phase 1 blueprint (architecture session):**
- Full MVP design in `ARCHITECT.md` — system topology, PostgreSQL schema, RabbitMQ events, NgRx state tree, 3-phase plan (A/B/C)

**Phase A scaffold (in repo):**
- `docker-compose.yaml` — PostgreSQL, Redis, RabbitMQ, Elasticsearch
- `backend/` — NestJS modular monolith; `frontend/` — Angular bootstrap
- Prisma schema + migration: `User`, `Profile`, `RefreshToken`
- Layout: separate `backend/` + `frontend/` (not Nx)

**AuthModule — complete through JWT protection:**
- `AuthController` — register, login, refresh (httpOnly cookie), logout
- `AuthService` — bcrypt hashing, token pair generation, refresh rotation, handle collision retry (max 3 on `P2002`)
- Global `ValidationPipe` in `main.ts` (`whitelist`, `forbidNonWhitelisted`, `transform`)
- DTO validation via `class-validator` on `RegisterDto` / `LoginDto` (limits in `AuthConfig` enum)
- **`JwtStrategy`** — passport-jwt validation of Bearer access tokens
- **`JwtAuthGuard`** — protects routes requiring authentication
- Related auth wiring (PassportModule, `@CurrentUser()` decorator, guard exports from `AuthModule`)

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

**Validation & registration (implemented):**
- Global pipe rejects unknown fields; register enforces password 8–72; login only requires non-empty password
- Handle collision: retry with new suffix on `P2002`; limits/error codes in enums — no magic strings

**NestJS modules planned:**
AuthModule, UsersModule, ProfilesModule, SocialGraphModule, PostsModule, EngagementModule, FeedModule, SearchModule, EventsModule, InfrastructureModule

**RabbitMQ topology:**
- Exchange: `connecthub.events` (topic, durable)
- Queues: `search.indexing`, `feed.cache`, `notifications` (log-only stub)
- DLX: `connecthub.events.dlx` → `connecthub.events.dlq`
- Core events: `post.created`, `user.followed` with standard DomainEvent envelope

## Problems solved

- "Global Feed" clarified: follow-based home timeline, not site-wide public firehose
- Register/login accepted any JSON shape — fixed with global `ValidationPipe` + DTO decorators
- Rare handle unique constraint failure — retry loop in `AuthService.register()`
- ESLint: `no-unsafe-enum-comparison`, `no-floating-promises` on bootstrap — resolved

## Current state

- **Done:** Phase A backend auth stack — register/login/refresh/logout, input validation, JWT strategy + guard
- **Not started:** `UsersModule`, `ProfilesModule`; Angular auth (interceptor, NgRx slice); GitHub Actions
- **Phase A exit gate not met:** Register → login → edit profile → session survives page refresh
- **Known review debt (optional):** whitespace-only names → empty `displayName`; e2e bootstrap missing global pipes; no auth validation tests

## Next session starts with

Run `/remember restore`, then build **`UsersModule`** and **`ProfilesModule`** (Phase A steps 5–6 per `ARCHITECT.md`):

1. **UsersModule** — authenticated user identity endpoints (e.g. get current user); export domain service for cross-module use
2. **ProfilesModule** — CRUD own profile (`PATCH /profiles/me`), public get by handle (`GET /profiles/:handle`); wire `@JwtAuthGuard` + `@CurrentUser()`
3. DTOs with class-validator; profile field limits aligned to Prisma schema (`handle`, `displayName`, `headline`, `bio`, `avatarUrl`)

After backend profile APIs work, move to Angular auth bootstrap (interceptor, NgRx slice, profile edit UI).

## Open questions

- Which review findings to fix vs defer before ProfilesModule?
- Exact rate limit thresholds — tunable defaults, not blocking
- Email verification and password reset — deferred to Phase 2
- Hashtag parsing/indexing — deferred; ES indexes plain content for MVP
