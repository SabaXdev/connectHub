# ConnectHub — Phase 1 Architecture

> Professional social network combining LinkedIn-style professional networking, Twitter/X-style fast messaging, and Discord-style real-time community — built 0-to-1.

Last updated: 2026-07-04

---

## Overview

ConnectHub Phase 1 is a professional social network MVP: users register and authenticate with JWT, build asymmetric follow relationships, create text posts with comments and likes, and browse a chronological home feed of content from people they follow. The backend is a NestJS modular monolith backed by PostgreSQL (Prisma), with Redis for caching and rate limiting, RabbitMQ for async event processing, and Elasticsearch for full-text search. The Angular 19+ frontend uses NgRx with normalized entity state. The design favors simplicity over premature optimization — pull-based feed queries, direct event publishing, and no fan-out or outbox patterns until scale demands them.

---

## Technical Stack

| Layer | Technology |
|-------|------------|
| Frontend | Angular 19+, NgRx (global state management) |
| Backend | NestJS (modular monolith, decoupled for future extraction) |
| Primary database | PostgreSQL (relational: users, connections, posts) |
| Caching & real-time prep | Redis (feed caching, rate limiting, WebSocket pub/sub adapter) |
| Message broker | RabbitMQ (event-driven async: notifications, analytics, syncs) |
| Search | Elasticsearch (full-text search: profiles, posts, hashtags) |
| Infrastructure | Docker & Docker Compose (local dev), AWS S3 (media storage) |
| CI/CD | GitHub Actions (linting, testing, docker builds) |

---

## Phase 1 Scope (MVP Foundations)

1. **Authentication** — JWT + refresh tokens
2. **User Profiles & Follower/Following graph** — asymmetric follows
3. **Posts** — CRUD, text-only
4. **Comments & Likes**
5. **Home Feed** — chronological, follow-based timeline

**Deferred to later phases:** WebSocket real-time feed, S3 upload flow, email verification, password reset, hashtag parsing, explore/public firehose, fan-out-on-write, transactional outbox.

---

## Language We Agreed On

| Term | Definition |
|------|------------|
| **User** | Auth identity (email, password hash). JWT `sub` maps here. |
| **Profile** | Public persona (handle, display name, headline, bio, avatar URL). 1:1 with User. |
| **Follow** | Asymmetric, Twitter-style. A follows B does not imply B follows A. |
| **Post** | Text-only user content in Phase 1. Soft-deleted via `deletedAt`. |
| **Home Feed** | Chronological timeline of posts from followed users + the current user's own posts. Not a global public firehose. |

---

## Decisions Made

| Decision | Choice | Reasoning |
|----------|--------|-----------|
| Feed model | Pull (SQL join) + Redis page cache | MVP simplicity; no fan-out infrastructure |
| Event publishing | Fire-and-forget + API retry | Faster to ship; rare loss acceptable at MVP scale |
| JWT strategy | In-memory access + httpOnly refresh cookie | Security/usability balance without localStorage risk |
| ORM | Prisma | Type-safe, strong migrations, NestJS-friendly |
| Feed scope | Follow-based home timeline | Not a global public firehose |
| User/Profile split | Separate tables, 1:1 | Clean auth vs public persona separation |
| Post visibility | `PUBLIC` only in MVP | `FOLLOWERS_ONLY` enum reserved, not enforced yet |
| Follow model | Asymmetric (Twitter-style) | Not mutual LinkedIn-style connections |
| Process model | Single NestJS process (API + consumers) | Modular monolith; extract later |

### Assumptions

- Phase 1 posts are text-only; S3 upload flow deferred (avatar URL is a string field only)
- Search is eventually consistent (ES lags PG by seconds — acceptable for MVP)
- WebSocket real-time feed updates deferred; REST polling / manual refresh for MVP
- Rate limiting via Redis on write endpoints (posts, follows) — basic thresholds, tunable later
- Email verification and password reset deferred to Phase 2
- Hashtag parsing/indexing deferred; ES indexes plain post content and profile fields

---

## 1. System Topology

### Component roles

| Component | Role in MVP |
|-----------|-------------|
| **Angular + NgRx** | Auth state, profile, feed pagination, optimistic UI for likes |
| **NestJS (modular monolith)** | REST API + WebSocket gateway stub (Redis adapter ready) |
| **PostgreSQL** | Source of truth for users, profiles, follows, posts, comments, likes |
| **Redis** | Rate limits, feed page cache, refresh-token blocklist, future WS pub/sub |
| **RabbitMQ** | Decouple write path from ES indexing, notifications, analytics |
| **Elasticsearch** | Full-text search on profiles/posts/hashtags |
| **S3** | Avatar/media (Phase 1: URL field only; upload flow Phase 2) |

### Core action: create post → search sync

```mermaid
sequenceDiagram
    participant Client as Angular + NgRx
    participant API as NestJS API
    participant PG as PostgreSQL
    participant Redis as Redis
    participant RMQ as RabbitMQ
    participant Worker as NestJS Consumer
    participant ES as Elasticsearch

    Client->>API: POST /posts (JWT + cookie)
    API->>Redis: Rate limit check
    API->>PG: INSERT post (Prisma)
    PG-->>API: post row
    API->>RMQ: publish post.created (best-effort)
    API->>Redis: DEL feed:{followerId}:* (author's followers)
    API-->>Client: 201 + post DTO

    RMQ->>Worker: consume post.created
    Worker->>ES: upsert posts index doc
    Worker->>Redis: invalidate feed cache (backup path)
```

### NestJS module map

```
AppModule
├── AuthModule
├── UsersModule
├── ProfilesModule
├── SocialGraphModule
├── PostsModule
├── EngagementModule
├── FeedModule
├── SearchModule
├── EventsModule          (publisher + consumers)
└── InfrastructureModule  (Prisma, Redis, RMQ, ES clients)
```

Each module owns its Prisma queries, DTOs, and controller. Cross-module calls go through exported domain services, not direct repository access — this is what makes future service extraction painless.

---

## 2. Database Modeling (PostgreSQL + Prisma)

### Entity-relationship overview

```mermaid
erDiagram
    users ||--|| profiles : has
    users ||--o{ posts : authors
    users ||--o{ comments : writes
    users ||--o{ likes : gives
    users ||--o{ follows : follower
    users ||--o{ follows : followee
    posts ||--o{ comments : has
    posts ||--o{ likes : receives

    users {
        uuid id PK
        varchar email UK
        varchar password_hash
        enum status
        timestamptz created_at
        timestamptz updated_at
    }

    profiles {
        uuid id PK
        uuid user_id FK UK
        varchar handle UK
        varchar display_name
        varchar headline
        text bio
        varchar avatar_url
        timestamptz created_at
        timestamptz updated_at
    }

    follows {
        uuid id PK
        uuid follower_id FK
        uuid followee_id FK
        timestamptz created_at
    }

    posts {
        uuid id PK
        uuid author_id FK
        text content
        enum visibility
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    comments {
        uuid id PK
        uuid post_id FK
        uuid author_id FK
        text content
        timestamptz created_at
        timestamptz updated_at
        timestamptz deleted_at
    }

    likes {
        uuid id PK
        uuid user_id FK
        uuid post_id FK
        timestamptz created_at
    }
```

### Table definitions

**`users`**
- `id` UUID PK (`gen_random_uuid()`)
- `email` UNIQUE NOT NULL
- `password_hash` NOT NULL
- `status` ENUM: `ACTIVE`, `SUSPENDED`, `DELETED`
- `created_at`, `updated_at`

**`profiles`** (1:1 with users)
- `user_id` FK → users, UNIQUE
- `handle` UNIQUE (indexed, lowercase normalized)
- `display_name`, `headline`, `bio`, `avatar_url`

**`follows`**
- `follower_id`, `followee_id` → users
- UNIQUE (`follower_id`, `followee_id`)
- CHECK `follower_id != followee_id`

**`posts`**
- `author_id` → users
- `content` TEXT (max length enforced in app layer)
- `visibility` ENUM: `PUBLIC`, `FOLLOWERS_ONLY` (default `PUBLIC` for MVP)
- Soft delete: `deleted_at`

**`comments`**
- `post_id`, `author_id`, `content`, soft delete

**`likes`**
- `user_id`, `post_id` — UNIQUE (`user_id`, `post_id`) — one like per user per post

**`refresh_tokens`**
- `id`, `user_id`, `token_hash`, `expires_at`, `revoked_at`, `device_fingerprint` (optional)

### High-throughput indexes

```sql
-- Feed: posts from followed users, chronological
CREATE INDEX idx_posts_author_created ON posts (author_id, created_at DESC)
  WHERE deleted_at IS NULL;

-- Global/home feed query pattern
CREATE INDEX idx_follows_follower ON follows (follower_id, followee_id);
CREATE INDEX idx_follows_followee ON follows (followee_id, follower_id);

-- Engagement
CREATE INDEX idx_comments_post_created ON comments (post_id, created_at ASC)
  WHERE deleted_at IS NULL;
CREATE UNIQUE INDEX idx_likes_user_post ON likes (user_id, post_id);

-- Profile lookup
CREATE UNIQUE INDEX idx_profiles_handle_lower ON profiles (lower(handle));

-- Cursor pagination (keyset)
CREATE INDEX idx_posts_created_id ON posts (created_at DESC, id DESC)
  WHERE deleted_at IS NULL;
```

### Home feed query (pull model + keyset pagination)

```sql
SELECT p.* FROM posts p
WHERE p.deleted_at IS NULL
  AND p.author_id IN (
    SELECT followee_id FROM follows WHERE follower_id = :me
    UNION SELECT :me
  )
  AND (p.created_at, p.id) < (:cursorAt, :cursorId)
ORDER BY p.created_at DESC, p.id DESC
LIMIT 20;
```

**Redis cache key:** `feed:{userId}:page:{cursorHash}` → TTL 90s. Invalidated on `post.created` and `user.followed`.

Denormalized counters (`posts.like_count`, `posts.comment_count`) are optional in Phase 1; compute via `COUNT(*)` or add in Phase 2 if hot.

---

## 3. Event-Driven Strategy (RabbitMQ)

### Topology

**Pattern:** Topic exchange + durable queues + dead-letter exchange (DLX) for poison messages.

```
Exchange: connecthub.events (topic, durable)

Queues:
  search.indexing        ← routing: post.*, profile.*, user.followed
  feed.cache             ← routing: post.created, user.followed, user.unfollowed
  notifications          ← routing: post.created, user.followed, comment.created (Phase 1 stub)
  analytics              ← routing: # (Phase 1 stub consumer)

DLX: connecthub.events.dlx
  └── queue: connecthub.events.dlq
```

**Publisher:** NestJS API publishes after successful Prisma commit (fire-and-forget). On RMQ failure, log + return success anyway (post exists). Optional background retry or manual re-index endpoint for recovery.

**Consumers:** Same NestJS process via `EventsModule` / `WorkerModule` (still monolith, separate concern).

### Event envelope (all events)

```typescript
interface DomainEvent<T extends string, P> {
  eventId: string;        // UUID, idempotency key
  eventType: T;
  aggregateId: string;    // postId | userId
  aggregateType: 'Post' | 'User' | 'Follow';
  occurredAt: string;     // ISO-8601
  version: 1;
  payload: P;
  metadata: {
    correlationId: string;
    causationId?: string;
    userId?: string;      // actor
  };
}
```

### Event: `post.created`

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440001",
  "eventType": "post.created",
  "aggregateId": "post-uuid",
  "aggregateType": "Post",
  "occurredAt": "2026-07-02T14:30:00.000Z",
  "version": 1,
  "payload": {
    "postId": "post-uuid",
    "authorId": "user-uuid",
    "authorHandle": "jane-dev",
    "content": "Shipped our MVP feed today.",
    "visibility": "PUBLIC",
    "createdAt": "2026-07-02T14:30:00.000Z"
  },
  "metadata": {
    "correlationId": "req-abc-123",
    "userId": "user-uuid"
  }
}
```

**Consumers:** `search.indexing` → ES `posts` index; `feed.cache` → invalidate follower feed keys; `notifications` → no-op or log in MVP.

### Event: `user.followed`

```json
{
  "eventId": "550e8400-e29b-41d4-a716-446655440002",
  "eventType": "user.followed",
  "aggregateId": "follow-uuid",
  "aggregateType": "Follow",
  "occurredAt": "2026-07-02T15:00:00.000Z",
  "version": 1,
  "payload": {
    "followId": "follow-uuid",
    "followerId": "user-a-uuid",
    "followeeId": "user-b-uuid",
    "followerHandle": "alice",
    "followeeHandle": "bob",
    "createdAt": "2026-07-02T15:00:00.000Z"
  },
  "metadata": {
    "correlationId": "req-def-456",
    "userId": "user-a-uuid"
  }
}
```

**Consumers:** `feed.cache` → invalidate follower's feed cache; `search.indexing` → optional profile graph metadata; `notifications` → future "X followed you".

**Idempotency:** Consumers store `processed_events(event_id)` in PG or Redis SET with TTL to safely retry.

---

## 4. Frontend State Design (NgRx)

### Feature state tree

```
AppState
├── router ( @ngrx/router-store )
├── auth
│   ├── user: AuthUser | null
│   ├── accessToken: string | null      // memory only; cleared on logout
│   ├── status: AuthStatus              // enum: Idle | Loading | Authenticated | Error
│   └── error: string | null
├── profile
│   ├── entities: Dictionary<Profile>   // keyed by userId OR handle
│   ├── handles: Dictionary<userId>     // handle → userId index
│   ├── currentUserProfile: Profile | null
│   └── status / error per operation
├── socialGraph
│   ├── followingIds: string[]
│   ├── followersCount: number
│   ├── followingCount: number
│   └── loading / error
├── posts
│   ├── entities: Dictionary<Post>
│   └── idsByAuthor: Dictionary<string[]>
├── engagement
│   ├── commentsByPostId: Dictionary<string[]>
│   ├── commentEntities: Dictionary<Comment>
│   └── likedPostIds: Set<string>       // current user's likes
├── feed
│   ├── postIds: string[]               // ordered IDs only (not full posts)
│   ├── cursor: FeedCursor | null
│   ├── status: FeedStatus
│   └── hasMore: boolean
└── ui
    ├── pendingLikes: Record<postId, boolean>  // optimistic UI
    └── toasts / global loaders
```

### Normalization strategy (avoid memory leaks)

| Pattern | Why |
|---------|-----|
| **EntityAdapter** for `posts`, `profiles`, `comments` | Single source of truth; feed holds IDs only |
| **Feed pagination cap** | Keep max ~200 post IDs in memory; drop oldest on overflow |
| **Route-level store reset** | On logout: `Store.dispatch(clearAllUserState())` — auth + profile + feed + engagement |
| **Effects unsubscribe** | Use `takeUntil(destroy$)` or `@ngrx/component` store signals where appropriate |
| **No duplicated post objects** | Feed selector: `feed.postIds.map(id => posts.entities[id])` |
| **Router store for profile pages** | `/profile/:handle` loads entity by handle without polluting feed |

### Key selectors & effects

- `selectFeedPosts` — join `feed.postIds` + `posts.entities`
- `FeedEffects.loadFeed$` — cursor-based infinite scroll
- `PostsEffects.createPost$` — on success: prepend ID to feed if author is self or in following
- `EngagementEffects.toggleLike$` — optimistic update + rollback on failure

### Auth flow (JWT)

- **Access token:** short-lived (~15 min), stored in NgRx memory
- **Refresh token:** `httpOnly`, `Secure`, `SameSite=Strict` cookie
- On page refresh: silent refresh via cookie → new access token → restore session
- Angular interceptor: attach access token; on 401, queue requests and refresh via cookie (`withCredentials: true`)

---

## 5. Step-by-Step Implementation Plan

### Phase A — Foundation (Week 1–2)

**Goal:** Runnable stack, auth, user identity, CI. Unblocks everything else.

1. Repo scaffold — `frontend/` + `backend/`, Docker Compose (PG, Redis, RMQ, ES)
2. NestJS bootstrap — ConfigModule, PrismaModule, health checks (`/health`), global ValidationPipe
3. Prisma schema — `User`, `Profile`, `RefreshToken`; run initial migration
4. AuthModule — register, login, refresh (cookie), logout (revoke + clear cookie), JWT guard, `@CurrentUser()` decorator
5. ProfilesModule — CRUD own profile, get by handle (public)
6. Angular bootstrap — routing, auth interceptor (`withCredentials`), refresh-on-401 queue, auth NgRx slice
7. GitHub Actions — lint, unit tests, Docker build smoke test

**Exit gate:** Register → login → edit profile → session survives page refresh.

---

### Phase B — Social Graph + Content (Week 3–4)

**Goal:** Posts, follows, engagement — synchronous API complete.

1. Prisma migration — `Follow`, `Post`, `Comment`, `Like` + indexes
2. SocialGraphModule — follow/unfollow (idempotent), paginated followers/following lists
3. PostsModule — create, read, update (own), soft-delete (own)
4. EngagementModule — comment CRUD, like/unlike (toggle, idempotent)
5. EventsModule — RabbitMQ connection, publisher service, event envelope builder
6. Publish events — `post.created` on post create, `user.followed` on follow
7. Angular features — profile page (view + follow btn), post composer, post detail + comments, like toggle
8. NgRx slices — `posts`, `engagement`, `socialGraph` with EntityAdapter normalization

**Exit gate:** Follow user → create post → comment → like. All via REST, no feed yet.

---

### Phase C — Feed, Search, Hardening (Week 5–6)

**Goal:** Chronological feed, ES search, cache, production readiness. MVP demo-ready.

1. FeedModule — home feed endpoint with keyset pagination, Redis cache layer
2. Feed cache invalidation — consumer on `post.created` + `user.followed`
3. SearchModule — ES index mappings for `profiles` and `posts`
4. Search consumer — index on `post.created`, `profile.updated`
5. Search API — `GET /search?q=&type=profiles|posts`
6. Rate limiting — Redis sliding window on `POST /posts`, `POST /follows` (e.g. 10/min)
7. Angular feed — infinite scroll, NgRx feed slice with cursor pagination
8. Angular search — basic search page
9. E2E test — register → follow → post → see in feed → find in search
10. Error handling pass — consistent API error shape, NgRx error states

**Exit gate:** Full MVP demo path works end-to-end with acceptable eventual consistency for search (< few seconds).

---

## Open Questions

| Question | Status |
|----------|--------|
| Monorepo tool (Nx vs separate `frontend/` + `backend/`) | Pick during Phase A scaffold |
| Exact rate limit thresholds | Tunable defaults, not blocking |
| Email verification & password reset | Deferred to Phase 2 |
| Hashtag parsing/indexing | Deferred; ES indexes plain content for MVP |

---

## Trade-offs Considered (and rejected for MVP)

| Option | Why not for MVP |
|--------|-----------------|
| Fan-out-on-write feed | Adds Redis list management per follower; unnecessary at MVP scale |
| Transactional outbox | Guarantees event delivery but adds table + poller; rare loss acceptable |
| localStorage for refresh token | Simpler but weaker XSS posture; httpOnly cookie chosen instead |
| Global public firehose feed | Different product surface; home timeline is the agreed MVP scope |
| TypeORM | Prisma chosen for type safety and migration DX |
