#!/usr/bin/env bash
# Pobiera blokadę reklam i kopiuje listy zagrożeń do programu. Uruchamiaj przed budowaniem.
set -euo pipefail
cd "$(dirname "$0")/.."
WERSJA=1.78.2 SUMA=8e2ab7a53250b3543318fe5bf98c5017333296b5d24d6070add67142818d10fe
D=android/app/src/main/assets
curl -sLf --retry 3 -o "$D/ublock.xpi" "https://github.com/gorhill/uBlock/releases/download/$WERSJA/uBlock0_$WERSJA.firefox.signed.xpi"
echo "$SUMA  $D/ublock.xpi" | sha256sum -c -
[ -f listy-wydanie/cert.txt ] || node skrypty/pobierz-listy.js --wydanie
mkdir -p "$D/listy"
for l in cert urlhaus hagezi-tif hagezi-fake stalkerware; do cp "listy-wydanie/$l.txt" "$D/listy/"; done
