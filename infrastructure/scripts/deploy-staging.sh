#!/usr/bin/env bash
set -euo pipefail

ENV_FILE=".env.staging"
COMPOSE_FILE="docker-compose.staging.yml"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Copy .env.staging.example to .env.staging and fill staging secrets first."
  exit 1
fi

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps

cat <<'EOF'

Health checks:
  docker compose --env-file .env.staging -f docker-compose.staging.yml logs api --tail=100
  curl http://<staging-host>:<NGINX_PUBLISHED_PORT>/api/health

Migrations are not run automatically. Review and run intentionally:
  docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:show
  docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run migration:run

Seeds are not run automatically:
  docker compose --env-file .env.staging -f docker-compose.staging.yml exec api npm run seed:run
EOF
