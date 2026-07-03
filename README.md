# ConnectHub

Professional social network MVP — Angular frontend, NestJS backend, PostgreSQL, Redis, RabbitMQ, and Elasticsearch.

## Stack

| Layer | Tech |
|-------|------|
| Frontend | Angular |
| Backend | NestJS |
| Database | PostgreSQL (Prisma) |
| Cache | Redis |
| Messaging | RabbitMQ |
| Search | Elasticsearch |

## Prerequisites

- Node.js 20+
- Docker Desktop
- npm

## Local setup

### 1. Start infrastructure

```bash
docker compose up -d
```

Services:

| Service | Port |
|---------|------|
| PostgreSQL | 5433 |
| Redis | 6379 |
| RabbitMQ (AMQP) | 5672 |
| RabbitMQ (UI) | 15672 |
| Elasticsearch | 9200 |

### 2. Backend

```bash
cd backend
cp .env.example .env
npm install
npx prisma generate
npx prisma migrate dev
npm run start:dev
```

API runs at `http://localhost:3000`.

### 3. Frontend

```bash
cd frontend
npm install
npm start
```

App runs at `http://localhost:4200`.

## Project structure

```
connectHub/
├── backend/          # NestJS API
├── frontend/         # Angular app
└── docker-compose.yaml
```

## Auth (Phase A)

- `POST /auth/register` — create account + profile
- `POST /auth/login` — returns access token; sets httpOnly refresh cookie
- `POST /auth/refresh` — rotate refresh token, return new access token
- `POST /auth/logout` — revoke refresh token, clear cookie
