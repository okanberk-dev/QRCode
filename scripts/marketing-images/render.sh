#!/bin/bash
# Renders pictures and exports them into the site. Run it in a work folder (see README.md).
# usage: ./render.sh [name...]     all pictures when no name is given
cd "$(dirname "$0")" || exit 1
PY=${PY:-./venv/bin/python}; SAMPLES=${SAMPLES:-72}; THREADS=${THREADS:-3}
ALL="masa-karti-kafe masa-karti-kafe-dikey kapanis qr-seti yorum-telefon bildirim-telefon google-profil google-profil-2 pulse-ai-taslak analitik-bloklar qr-menu sadakat-karti anket-telefon denetim-listesi mesai-kapi mesai-telefon subeler-maket sektor-restoran sektor-otel sektor-klinik sektor-kuafor sektor-magaza sektor-paket esit-baglanti dort-yontem adisyon-kabi hakkimizda olumsuz-yorum yorum-linki cok-platform bos-stand zarf zaman"
NAMES=${*:-$ALL}
for l in '' en; do IMG_LANG=$l node textures.cjs; IMG_LANG=$l node statusbar.cjs; done
cp tex/lock.png scr/; cp tex-en/lock.png scr-en/
for n in $NAMES; do
  nice -n 12 $PY run.py final 1 "$SAMPLES" "$THREADS" "$n" 2>&1 | grep -E "DONE|Error"
  # English: only the printed and on-screen text is painted again.
  IMG_LANG=en nice -n 12 $PY run_en.py "$SAMPLES" "$THREADS" "$n" 2>&1 | grep -E "DONE|NONE|Error"
done
node merge-en.cjs $* && node retouch.cjs && node export.cjs $*
