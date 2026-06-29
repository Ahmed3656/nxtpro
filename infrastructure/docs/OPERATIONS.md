# Staging Operations

This document keeps high-risk operator commands visible and deliberate.

## Runtime References

- [NGINX reverse proxy](NGINX_REVERSE_PROXY.md)
- Server Docker operations: `../../server/docs/runtime/DOCKER_OPERATIONS.md`
- Server media/CDN strategy: `../../server/docs/runtime/MEDIA_AND_CDN.md`
- Server caching strategy: `../../server/docs/runtime/CACHING.md`

Staging Redis defaults to the local Compose Redis service with
`REDIS_PROVIDER=local`. To switch to Upstash, set `REDIS_PROVIDER=upstash` and
provide the normal Redis TCP URL in `REDIS_URL`, for example
`rediss://default:<token>@<host>:6379`. This uses ioredis/BullMQ, not the
`@upstash/redis` REST client. The staging Compose file keeps the local Redis
container as the default and may leave it running unused in Upstash mode unless
a future override/profile disables it.

## Safe Compose Wrappers

From `infrastructure/`:

```bash
npm run staging:config
npm run staging:pull
npm run staging:up
npm run staging:down
npm run staging:ps
npm run staging:logs
```

These scripts do not run migrations, seeds, or destructive volume deletion.
`npm run staging:deploy` uses Bash and is intended for Linux, macOS, or VPS
shells.

## Migration Safety

Review pending migrations:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:show
```

Before running migrations:

- confirm the target environment;
- take a database backup;
- confirm rollback expectations;
- verify `DB_MIGRATIONS_RUN=false` for normal startup.

Run migrations intentionally:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:run
```

## Seed Safety

Seed only as an intentional operator action:

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run seed:run
```

`seed:run` creates or activates admin-role accounts. Do not run it casually.

## Logs And Health

```bash
docker compose --env-file .env.staging -f docker-compose.staging.yml logs api --tail=100
docker compose --env-file .env.staging -f docker-compose.staging.yml ps
curl http://<staging-host>:<NGINX_PUBLISHED_PORT>/api/health
```

Use `API_PUBLISHED_PORT` only for host-local debugging when it is bound to
`127.0.0.1`.

## Reverse Proxy And TLS

NGINX is implemented as the HTTP staging entrypoint. TLS, Certbot, and domain
automation are intentionally not implemented yet.

## Media Storage

Uploads remain on the `api_uploads` Docker volume and are served through
`/uploads` via the API and NGINX. `CDN_BASE_URL` is optional fronting only; no
cloud media provider exists yet.
