#!/usr/bin/env bash
#
# Check, build, deploy and verify MovieSeats.app, in that order.
#
#     ./scripts/deploy.sh
#
# Wrangler needs a Cloudflare login. This script uses, in order: CLOUDFLARE_API_TOKEN from the
# environment, CLOUDFLARE_API_TOKEN from ~/.seatwise-secrets, then your `npx wrangler login`
# session. A token needs the Workers Scripts:Edit permission (the "Edit Cloudflare Workers"
# template). It runs on your own computer: cloud sessions have no token to use.

set -euo pipefail

cd "$(dirname "$0")/.."

SITE=https://movieseats.app

if [ -n "$(git status --porcelain)" ]; then
  echo "! Working tree is not clean. Deploying anyway, but what goes live will not match any commit." >&2
fi

TOKEN="${CLOUDFLARE_API_TOKEN:-}"
if [ -z "$TOKEN" ] && [ -f "$HOME/.seatwise-secrets" ]; then
  TOKEN=$(sed -n 's/^[[:space:]]*CLOUDFLARE_API_TOKEN[[:space:]]*=[[:space:]]*//p' "$HOME/.seatwise-secrets" \
          | tr -d '"'"'"' \t\r\n')
fi

if [ -n "$TOKEN" ]; then
  export CLOUDFLARE_API_TOKEN="$TOKEN"
  echo "→ Using a Cloudflare API token"
elif npx wrangler whoami 2>/dev/null | grep -q "You are logged in"; then
  echo "→ Using your wrangler login"
else
  echo "✗ No CLOUDFLARE_API_TOKEN, none in ~/.seatwise-secrets, and no \`npx wrangler login\`." >&2
  echo "  Nothing was built or deployed. Run \`npx wrangler login\`, or put" >&2
  echo "  CLOUDFLARE_API_TOKEN=<token> in ~/.seatwise-secrets (Edit Cloudflare Workers template)." >&2
  exit 1
fi

echo "→ Installing dependencies"
npm ci --silent

echo "→ Type check and tests"
npm run check --silent

echo "→ Building and deploying"
# wrangler runs the build in wrangler.jsonc (node worker/build.mjs) before uploading.
OUTPUT=$(npx wrangler deploy 2>&1 | tee /dev/stderr)
VERSION=$(printf '%s' "$OUTPUT" | sed -n 's/.*Current Version ID: *//p' | tail -1)

echo "→ Checking the live site"
sleep 5
HOME_STATUS=$(curl -s -o /dev/null -w "%{http_code}" --max-time 15 "$SITE/" || true)
AI=$(curl -s --max-time 15 "$SITE/api/assistant" || true)

echo
echo "Deployed $(git rev-parse --short HEAD) ($(git rev-parse --abbrev-ref HEAD))${VERSION:+, Worker version $VERSION}"
echo "  $SITE/ → $HOME_STATUS"
echo "  $SITE/api/assistant → $AI"

if [ "$HOME_STATUS" != "200" ]; then
  echo "✗ The home page did not return 200." >&2
  exit 1
fi
if ! printf '%s' "$AI" | grep -q '"enabled":true'; then
  echo "! Quick search reports it is off. Set the key with \`npx wrangler secret put ANTHROPIC_API_KEY\`." >&2
  exit 1
fi
echo "✓ Live, and Quick search is on."
