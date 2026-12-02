#!/usr/bin/env bash
# Tras `npm run build`:
#  1. renombra dist/dev.html → dist/index.html (lo que publica la rama gh-pages);
#  2. copia la versión compilada a la raíz del repositorio, para que GitHub Pages
#     funcione también con la fuente «Deploy from a branch → main / (root)».
set -euo pipefail
cd "$(dirname "$0")/.."
mv dist/dev.html dist/index.html
touch dist/.nojekyll
rm -rf assets brand index.html favicon.svg
cp -R dist/assets dist/brand dist/index.html dist/favicon.svg .
touch .nojekyll
