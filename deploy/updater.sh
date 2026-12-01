#!/bin/sh
# Corre dentro del servicio "updater" de docker-compose.prod.yml.
# Baja las imágenes nuevas que publicó GitHub Actions y recrea solo los contenedores cuya imagen cambió.
set -u

INTERVAL="${INTERVAL:-300}"
COMPOSE="docker compose -f docker-compose.prod.yml"

if [ -n "${GHCR_TOKEN:-}" ]; then
  # Las imágenes de un repo privado son privadas: hace falta un token con permiso read:packages.
  echo "$GHCR_TOKEN" | docker login ghcr.io -u "${GHCR_USER:?falta GHCR_USER}" --password-stdin >/dev/null \
    || echo "updater: no se pudo iniciar sesión en ghcr.io (revisá GHCR_USER y GHCR_TOKEN)"
fi

echo "updater: revisando imágenes nuevas cada ${INTERVAL}s"
while true; do
  if $COMPOSE pull --quiet api web; then
    $COMPOSE up -d --no-build api web
    docker image prune -f >/dev/null
  else
    echo "updater: falló el pull, reintento en ${INTERVAL}s"
  fi
  sleep "$INTERVAL"
done
