#!/bin/sh
set -eu

node /app/scripts/docker-entrypoint.mjs
exec "$@"
