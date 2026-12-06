#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

run_root() {
  if [[ "${EUID:-$(id -u)}" -eq 0 ]]; then
    "$@"
  else
    sudo "$@"
  fi
}

echo "==> Building Next.js standalone bundle..."
npm run build

echo "==> Copying static assets and public directory..."
mkdir -p .next/standalone/.next
cp -r .next/static .next/standalone/.next/
cp -r public .next/standalone/

echo "==> Setting ownership on .next/standalone..."
run_root chown -R www-data:www-data .next/standalone

echo "==> Restarting niveshmarg service..."
run_root systemctl restart niveshmarg

echo "==> Deploy complete."
