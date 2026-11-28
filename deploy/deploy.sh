#!/usr/bin/env bash
# Deploys the portfolio API on the server: updates the checkout to origin/main, rebuilds
# the container, checks it answers, and rolls back to the previous build if it doesn't.
# It also installs the Caddy site file into Bullpen and reloads Caddy when that changes.
#
# Run on the server from anywhere:  bash ~/portfolio/deploy/deploy.sh
# Needs: API_DOMAIN in deploy/.env, and Bullpen checked out at $BULLPEN_DIR.
#
# The whole script is one { ... } block so bash reads all of it before running:
# `git merge` below can replace this file mid-run.
{
set -euo pipefail

BULLPEN_DIR="${BULLPEN_DIR:-$HOME/news-accumulator}"
cd "$(dirname "$0")/.."

# One deploy at a time
exec 9>/tmp/portfolio-deploy.lock
flock 9

git fetch --quiet origin main
old="$(git rev-parse HEAD)"
git merge --ff-only --quiet origin/main
new="$(git rev-parse HEAD)"
echo "Checkout: ${old:0:7} -> ${new:0:7}"

cd deploy
[ -f .env ] || { echo "deploy/.env is missing (see docker-compose.yml)" >&2; exit 1; }
api_domain="$(grep -E '^API_DOMAIN=' .env | cut -d= -f2- | tr -d '[:space:]')"
[ -n "$api_domain" ] || { echo "Set API_DOMAIN in deploy/.env, e.g. API_DOMAIN=henry-api.duckdns.org" >&2; exit 1; }

# Keep the running build so a failed deploy can go back to it
docker image tag portfolio-api:latest portfolio-api:previous 2>/dev/null || true
if ! docker compose build api; then
  echo "Build failed; the running API is unchanged. Checkout back to ${old:0:7}." >&2
  (cd .. && git reset --quiet --keep "$old")
  exit 1
fi
docker compose up -d

healthy() {
  for _ in $(seq 1 30); do
    if docker compose exec -T api wget -q -O /dev/null http://localhost:3000/api/quizzes/questions/random 2>/dev/null; then
      return 0
    fi
    sleep 1
  done
  return 1
}

if ! healthy; then
  echo "The new build didn't answer; rolling back to the previous one." >&2
  docker compose logs --tail 60 api >&2 || true
  if docker image inspect portfolio-api:previous >/dev/null 2>&1; then
    docker image tag portfolio-api:previous portfolio-api:latest
    docker compose up -d --no-build
  fi
  (cd .. && git reset --quiet --keep "$old")
  exit 1
fi
echo "API is up."

# Install or update the Caddy site in Bullpen and reload Caddy if it changed
site="$BULLPEN_DIR/deploy/sites/portfolio-api.caddy"
rendered="$(sed "s/{API_DOMAIN}/$api_domain/" portfolio-api.caddy)"
if [ "$rendered" != "$(cat "$site" 2>/dev/null)" ]; then
  printf '%s\n' "$rendered" > "$site"
  echo "Caddy site for $api_domain changed; reloading Caddy."
  (cd "$BULLPEN_DIR/deploy" && docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile)
fi
echo "Deployed ${new:0:7} at https://$api_domain"
}
