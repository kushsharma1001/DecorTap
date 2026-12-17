#!/bin/bash
set -e
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
if ! command -v node >/dev/null 2>&1 || ! node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24 ? 0:1)' ; then
  echo 'Please install Node.js 24 LTS or later from https://nodejs.org and reopen this launcher.'
  read -r -p 'Press Return to exit. '
  exit 1
fi
exec node start.mjs
