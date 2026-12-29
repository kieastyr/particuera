#!/bin/sh
set -eu
cd "$(git rev-parse --show-toplevel)"
if [ -n "$(git status --porcelain)" ]; then
  echo "未コミットの変更があります。配布するコミットを確認してください。" >&2
  exit 1
fi
node tests/smoke.cjs
mkdir -p dist
out="dist/PartiCuera-$(git rev-parse --short HEAD).zip"
git archive --format=zip --output="$out" HEAD LICENSE NOTICE README.md src/Code.gs src/Index.html src/Admin.html docs/01_START_HERE.md docs/02_OPERATIONS.md docs/03_REFERENCE.md docs/DEVELOPMENT.md docs/images assets/logo/particuera_logo_color.png assets/logo/particuera_logo_dark.png
echo "$out"
