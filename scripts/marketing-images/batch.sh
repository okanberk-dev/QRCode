#!/bin/bash
cd "$(dirname "$0")"
TR="masa-karti-kafe masa-karti-kafe-dikey qr-seti yorum-telefon google-profil pulse-ai-taslak analitik-bloklar qr-menu sadakat-karti anket-telefon denetim-listesi subeler-maket sektor-restoran sektor-otel sektor-klinik sektor-kuafor sektor-magaza sektor-paket kapanis esit-baglanti dort-yontem adisyon-kabi bildirim-telefon hakkimizda olumsuz-yorum yorum-linki cok-platform google-profil-2 bos-stand zarf zaman"
for n in $TR; do [ -f final/$n.png ] || nice -n 12 ./venv/bin/python run.py final 1 72 3 $n 2>&1 | grep DONE; done
echo ALLDONE
