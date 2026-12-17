#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
umask 077
finish(){
 result=$?
 if [ "$result" -ne 0 ]; then
  printf "\nSetup stopped. Review the message above before trying again.\n"
 fi
 printf "\nPress Return to close this window. "
 read -r answer || true
}
trap finish EXIT
usable_node(){
 command -v node >/dev/null 2>&1 && command -v npm >/dev/null 2>&1 && node -e 'process.exit(Number(process.versions.node.split(".")[0])>=24?0:1)'
}
cache="$HOME/.decor-tap-web-publish"
mkdir -p "$cache"
if ! usable_node; then
 export PATH="$cache/node/bin:$PATH"
fi
if ! usable_node; then
 if [ "$(uname -s)" != Darwin ]; then
  echo "Install Node.js 24 or newer from https://nodejs.org and try again."
  exit 1
 fi
 case "$(uname -m)" in
  arm64) arch=arm64 ;;
  x86_64) arch=x64 ;;
  *) echo "Install Node.js 24 from https://nodejs.org and try again."; exit 1 ;;
 esac
 printf "\nPreparing a private copy of Node.js 24 from nodejs.org for this launcher.\n"
 base="https://nodejs.org/dist/latest-v24.x"
 tempdir="$(mktemp -d "$cache/node-download.XXXXXX")"
 (
  cd "$tempdir"
  curl --proto '=https' --fail --silent --show-error --retry 2 "$base/SHASUMS256.txt" -o SHA256
  grep -E "^[a-f0-9]{64}  node-v24[.][0-9]+[.][0-9]+-darwin-$arch[.]tar[.]gz$" SHA256 > mac.sha
  archive="$(awk 'NR==1{print $2}' mac.sha)"
  test -n "$archive"
  curl --proto '=https' --fail --show-error --retry 2 "$base/$archive" -o "$archive"
  shasum -a 256 -c mac.sha
  mkdir -p "$cache/node"
  tar xzf "$archive" --strip-components=1 -C "$cache/node"
 )
 rm -f "$tempdir/"*.tar.gz "$tempdir/SHA256" "$tempdir/mac.sha"
 rmdir "$tempdir"
fi
node publish.mjs
