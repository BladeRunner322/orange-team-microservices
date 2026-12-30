#!/usr/bin/env bash
set -euo pipefail

mode=${1:-}
release_id=${2:-}
if ! { [[ "$mode" == publish && "$#" -eq 2 && "$release_id" =~ ^[0-9]+-[0-9]+$ ]] ||
       [[ "$mode" == rollback && "$#" -eq 1 ]]; }; then
  echo "Usage: deploy-frontend.sh publish RUN_ID-ATTEMPT | rollback" >&2
  exit 2
fi

cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.."
mkdir -p frontend/dist/releases
cd frontend/dist

# Публикация и откат меняют одну ссылку по очереди.
exec 9>.deploy.lock
flock 9

if [[ -e current && ! -L current ]]; then
  echo "current must be a symbolic link" >&2
  exit 1
fi
active=$(readlink current || true)
work=$(mktemp -d .deploy.XXXXXX)
trap 'rm -rf -- "$work"' EXIT

if [[ "$mode" == publish ]]; then
  release="releases/$release_id"
  target="$release/site"
  if [[ "$active" == "$target" ]]; then
    echo "Frontend is already active: $target"
    exit 0
  fi
  if [[ -e "$release" ]]; then
    echo "Release already exists: $release" >&2
    exit 1
  fi

  archive="incoming/frontend-$release_id.tar.gz"
  mkdir -p "$work/release/site"
  tar -xzf "$archive" -C "$work/release/site"
  if [[ ! -s "$work/release/site/index.html" || ! -d "$work/release/site/assets" ]]; then
    echo "Frontend build is incomplete: $archive" >&2
    exit 1
  fi

  # Ссылка на предыдущую версию хранится рядом с сайтом, вне корня Caddy.
  printf '%s\n' "$active" > "$work/release/previous"
  mv -T -- "$work/release" "$release"
else
  previous="${active%/site}/previous"
  if [[ ! -s "$previous" ]] || ! read -r target < "$previous" || [[ -z "$target" ]]; then
    echo "No previous frontend release" >&2
    exit 1
  fi
fi

if [[ ! "$target" =~ ^releases/[0-9]+-[0-9]+/site$ || ! -s "$target/index.html" ]]; then
  echo "Frontend release is invalid: $target" >&2
  exit 1
fi

# mv заменяет ссылку в пределах одной файловой системы.
ln -s -- "$target" "$work/current"
mv -Tf -- "$work/current" current
if [[ "$mode" == publish ]]; then
  rm -f -- "$archive"
fi
echo "Active frontend: $target"