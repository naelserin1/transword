#!/usr/bin/env bash
# Arma los paquetes en dist/:
#   TransWord-chrome.zip        → carpeta "TransWord" lista para "Cargar descomprimida" (Chrome, Edge, Brave…)
#   transword-firefox.xpi       → Firefox/LibreWolf (para firmar en Mozilla)
#   transword-chrome-store.zip  → para subir a la tienda de Chrome
set -euo pipefail
cd "$(dirname "$0")"

# La licencia MIT pide que LICENSE viaje con cada copia.
FILES=(manifest.json background.js glossary.js sentence.js content.js popup.html popup.js icons LICENSE)
VERSION=$(python3 -c 'import json;print(json.load(open("manifest.json"))["version"])')
mkdir -p dist
rm -f dist/*.zip dist/*.xpi

zip -r -q -X dist/transword-firefox.xpi "${FILES[@]}"

# Chrome no usa las líneas de Firefox.
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/TransWord"
cp -r "${FILES[@]}" "$tmp/TransWord/"
python3 - "$tmp/TransWord/manifest.json" <<'PY'
import json, sys
path = sys.argv[1]
m = json.load(open(path))
m.pop("browser_specific_settings", None)
m["background"] = {"service_worker": m["background"]["service_worker"]}
json.dump(m, open(path, "w"), indent=2, ensure_ascii=False)
PY
(cd "$tmp/TransWord" && zip -r -q -X - "${FILES[@]}") > dist/transword-chrome-store.zip

cp INSTALAR.txt "$tmp/TransWord/"
(cd "$tmp" && zip -r -q -X - TransWord) > dist/TransWord-chrome.zip

echo "Listo: TransWord $VERSION"
ls -1 dist
