#!/usr/bin/env bash
set -euo pipefail

ENV_FILE=".env.staging"
COMPOSE_FILE="docker-compose.staging.yml"

if [[ $# -ne 1 ]]; then
  echo "Usage: $0 <image-tag-or-full-image>"
  echo "Example: $0 ghcr.io/<owner>/nxtpro-server:<previous-tag>"
  echo "Example: $0 <previous-tag>"
  exit 1
fi

if [[ ! -f "$ENV_FILE" ]]; then
  echo "Missing $ENV_FILE. Copy .env.staging.example to .env.staging and fill staging secrets first."
  exit 1
fi

set -a
# shellcheck disable=SC1091
source "$ENV_FILE"
set +a

requested_image="$1"

if [[ "$requested_image" == */* ]]; then
  rollback_image="$requested_image"
else
  if [[ -z "${API_IMAGE:-}" ]]; then
    echo "API_IMAGE is missing from $ENV_FILE; pass a full image name instead."
    exit 1
  fi
  image_repo="${API_IMAGE%:*}"
  rollback_image="${image_repo}:${requested_image}"
fi

export API_IMAGE="$rollback_image"

docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" pull api
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d api
docker compose --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps

echo "Rolled staging API to $rollback_image"
