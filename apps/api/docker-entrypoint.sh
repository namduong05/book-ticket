#!/bin/sh
set -e

if [ "${RUN_MIGRATIONS:-true}" = "true" ]; then
  npx prisma migrate deploy --schema=apps/api/prisma/schema.prisma
fi

exec "$@"
