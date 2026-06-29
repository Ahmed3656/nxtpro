# NGINX Reverse Proxy

## What Was Implemented

Staging Compose now includes an `nginx` service using `nginx:alpine`.

Config file:

```text
infrastructure/nginx/nxtpro.staging.conf
```

Compose service:

```text
nginx -> api:3000
```

NGINX publishes `${NGINX_PUBLISHED_PORT:-80}:80`. The API service remains
published through `API_PUBLISHED_PORT` only as a localhost debug path in the
example env.

## Why NGINX Exists

NGINX gives staging one public HTTP entrypoint before domain and TLS automation
are chosen. It also centralizes upload body limits, forwarded headers, and
WebSocket upgrade behavior.

## Request Flow

```text
client
  -> http://<staging-host>:<NGINX_PUBLISHED_PORT>
  -> nginx
  -> api:3000
```

## Routed Paths

- `/api/` proxies API requests to the NestJS app.
- `/api/health` has an exact proxy location for health checks.
- `/uploads/` proxies local upload file serving through the API.
- `/socket.io/` proxies Socket.IO transport upgrades.
- `/chats` proxies the chat namespace path for WebSocket compatibility.

## Headers And WebSockets

NGINX forwards:

- `Host`
- `X-Real-IP`
- `X-Forwarded-For`
- `X-Forwarded-Proto`

Socket paths also set:

- `Upgrade`
- `Connection`

## Upload Body Size

`client_max_body_size` is set to `500m`, aligned with the default
`MAX_VIDEO_SIZE_MB=500`. If staging raises `MAX_VIDEO_SIZE_MB`, update the
NGINX config at the same time.

## Configuration

Relevant staging env values:

```text
NGINX_PUBLISHED_PORT=80
API_PUBLISHED_PORT=127.0.0.1:3000
UPLOAD_PUBLIC_BASE_URL=http://<staging-host>/uploads
CDN_BASE_URL=
```

Use `UPLOAD_PUBLIC_BASE_URL` that points at the public NGINX host or future
domain.

## Production-Ready Now

- real NGINX container in Compose;
- HTTP reverse proxy to the internal API service;
- upload route proxying;
- Socket.IO upgrade headers;
- health route through NGINX;
- API direct port documented as debug-only.

## Intentionally Not Implemented

- no TLS certificates;
- no HTTPS listener;
- no Certbot;
- no production domain hardcoding;
- no Caddy or Traefik.

## Domain And TLS Later

When a staging domain is chosen:

1. Set `server_name` in the NGINX config.
2. Add a real certificate management plan.
3. Add an HTTPS listener and redirect HTTP to HTTPS.
4. Update `UPLOAD_PUBLIC_BASE_URL`, `CORS_ORIGIN`, and client API URLs.
5. Re-run Compose config validation and smoke tests.

TLS automation is intentionally deferred so this packet does not create a
half-configured certificate system.

## How To Operate And Test

Syntax/config check:

```bash
npm run staging:config
```

With a running safe staging stack:

```bash
curl http://<staging-host>:<NGINX_PUBLISHED_PORT>/api/health
curl http://<staging-host>:<NGINX_PUBLISHED_PORT>/uploads/<file>
```

Then verify a chat Socket.IO client can connect through the public NGINX host.

## Known Risks

- There is no TLS, so credentials should not traverse public networks through
  this HTTP-only config.
- Local upload storage is still a single Docker volume.
- The NGINX upstream assumes the API listens on container port `3000`.
