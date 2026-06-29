# NxtPro Infrastructure

This folder is a starter scaffold for the future `nxtpro-infra` repository. It
deploys NxtPro backend infrastructure from prebuilt container images.

It intentionally does not contain server source code, client source code,
Terraform, Kubernetes, Ansible, TLS automation, or VPS SSH automation.

## Repository Split

- `nxtpro-server` owns the NestJS API source, tests, Dockerfile, CI, and GHCR
  image publishing.
- `nxtpro-client` owns the Expo client.
- `nxtpro-infra` should deploy prebuilt images such as
  `ghcr.io/<owner>/nxtpro-server:<tag>`.

The infra Compose file must consume published images only and must not build
from local application source paths.

## Prerequisites

- Docker with Docker Compose v2.
- Access to pull the server image from GitHub Container Registry.
- A completed `.env.staging` file with real staging secrets.
- A database backup plan before running migrations.

## Environment Setup

Copy the staging example:

```bash
cp .env.staging.example .env.staging
```

Fill every placeholder in `.env.staging`. Do not commit `.env.staging`.

Set `API_IMAGE` to an image published by the server repo, for example:

```text
API_IMAGE=ghcr.io/<owner>/nxtpro-server:latest
```

For safer staging rollouts, prefer an immutable SHA or semver tag over `latest`.

Staging Redis defaults to the local Compose Redis service:

```text
REDIS_PROVIDER=local
REDIS_HOST=redis
REDIS_PORT=6379
REDIS_PASSWORD=<local-redis-password>
REDIS_TLS=false
```

To use Upstash instead, set `REDIS_PROVIDER=upstash` and provide the normal
Redis TCP URL:

```text
REDIS_PROVIDER=upstash
REDIS_URL=rediss://default:<token>@one-peacock-72782.upstash.io:6379
```

The app still uses ioredis/BullMQ. Do not use or configure the `@upstash/redis`
REST client. The staging Compose file keeps the local Redis service as the
default and may leave that container running unused in Upstash mode unless a
future override/profile disables it. Validate BullMQ queue processing, progress
tracking, and cache behavior before relying on Upstash in production.

## Deploy Staging

```bash
./scripts/deploy-staging.sh
```

The script pulls images, starts the stack, and prints status. It does not run
migrations or seeds.

The staging public HTTP entrypoint is NGINX on `NGINX_PUBLISHED_PORT`. The API
direct published port is for local host debugging only.

## Runtime Docs

- [NGINX reverse proxy](docs/NGINX_REVERSE_PROXY.md)
- [Operations](docs/OPERATIONS.md)
- Server runtime docs:
  - `../server/docs/runtime/DOCKER_OPERATIONS.md`
  - `../server/docs/runtime/MEDIA_AND_CDN.md`
  - `../server/docs/runtime/CACHING.md`

## Migrations

Review pending migrations first:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:show
```

After reviewing and backing up the database, run:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:run
```

Keep `DB_MIGRATIONS_RUN=false` for normal startup. Set it to `true` only for a
deliberate startup-migration deployment plan.

## Seed Super Admins

Run seeding only as an intentional operator action:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run seed:run
```

`seed:run` creates or activates admin-role accounts and preserves existing
passwords. Do not run it casually.

## Rollback

Rollback by full image name:

```bash
./scripts/rollback-staging.sh ghcr.io/<owner>/nxtpro-server:<previous-tag>
```

Or pass only a tag to reuse the image repository from `.env.staging`:

```bash
./scripts/rollback-staging.sh <previous-tag>
```

## Health Checks

```bash
curl http://localhost:${NGINX_PUBLISHED_PORT}/api/health
curl http://localhost:${NGINX_PUBLISHED_PORT}/api/health/database
curl http://localhost:${NGINX_PUBLISHED_PORT}/api/health/all
```

For a remote staging host, replace `localhost` with the host name or IP.

## Limitations

- NGINX reverse proxy exists for HTTP staging traffic, but no TLS automation yet.
- No automated backups yet.
- No production domain setup yet.
- Media storage is a local Docker volume only.
- No client web/native deployment yet.
- No automatic VPS SSH deployment yet.
- No infra CI yet.
