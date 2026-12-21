#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
fi

if [ "${SEED_ON_START:-false}" = "true" ]; then
  node apps/api/prisma/seed.js
fi

exec "$@"
