#!/usr/bin/env bash
# Local PostgreSQL with demo data for the panels (see README.md here).
#   bash scripts/local-demo/setup.sh [database name]
# Writes .env.local when there is none; never touches a remote database.
set -euo pipefail
cd "$(dirname "$0")/../.."
DB="${1:-buaze}"
# An existing .env.local keeps its own password.
PW=$(sed -n 's#^DIRECT_URL="\{0,1\}postgresql://buaze:\([^@]*\)@127\.0\.0\.1.*#\1#p' .env.local 2>/dev/null || true)
URL="postgresql://buaze:${PW:-buaze}@127.0.0.1:5432/$DB"

pg_isready -q || { service postgresql start; sleep 3; }
sql() { su postgres -c "psql -qAt -v ON_ERROR_STOP=1" ; }
sql <<'SQL'
DO $do$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'buaze') THEN CREATE ROLE buaze LOGIN SUPERUSER PASSWORD 'buaze'; END IF;
  -- Older migrations name these two roles in their policies.
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
END $do$;
SQL
[ "$(echo "SELECT 1 FROM pg_database WHERE datname = '$DB'" | sql)" = 1 ] || echo "CREATE DATABASE \"$DB\" OWNER buaze" | sql

if [ ! -f .env.local ]; then
  cat > .env.local <<ENV
DATABASE_URL="$URL?connection_limit=10&pool_timeout=20"
DIRECT_URL="$URL"
JWT_SECRET="$(openssl rand -hex 32)"
CRON_SECRET="$(openssl rand -hex 16)"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
NEXT_PUBLIC_SITE_URL="http://localhost:3000"
FEATURE_AUDITS=on
ENV
fi

set -a; . ./.env.local; set +a
export DATABASE_URL="$URL?connection_limit=10&pool_timeout=20" DIRECT_URL="$URL"
npx prisma migrate deploy
npx tsx scripts/seed-mail-templates.ts
npx tsx scripts/seed-legal-documents.ts
npx tsx scripts/local-demo/seed.ts
