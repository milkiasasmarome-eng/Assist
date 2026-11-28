#!/bin/bash
# Testgerüst (nicht Teil der Anwendung): lokale PokerTH-Bot-Partie unter Xvfb aufzeichnen, um die Offline-Bilderkennung an einem
# unabhängig entwickelten Trainer zu prüfen. Der Tester spielt Check/Call (Taste F2), damit alle Straßen sichtbar werden.
# PokerTHs eigenes Protokoll (.pdb) dient ausschließlich als Referenz für die Auswertung, nie als Eingabe der Analyse.
# Aufruf: tools/pokerth/record.sh <zielverzeichnis> <sekunden>
set -e
OUT=$1; SECS=${2:-420}; export DISPLAY=:99
mkdir -p "$OUT/frames" "$OUT/home"
pgrep -x Xvfb >/dev/null || (Xvfb :99 -screen 0 1280x800x24 >/dev/null 2>&1 &) ; sleep 2
pkill -f /usr/games/pokerth || true; sleep 1
(HOME="$OUT/home" /usr/games/pokerth > "$OUT/pokerth.log" 2>&1 &); sleep 12
xdotool mousemove 225 91 click 1; sleep 3                                 # Start Local Game
xdotool mousemove 260 50 click --repeat 3 1 type "6"; sleep 0.5         # 6 Spieler
xdotool mousemove 197 247 click 1; sleep 4                              # OK
WIN=$(xdotool search --onlyvisible --name "PokerTH" | tail -1)
T0=$(date +%s%N); N=0; LAST=0
while [ $(( ($(date +%s%N) - T0) / 1000000000 )) -lt "$SECS" ]; do
  MS=$(( ($(date +%s%N) - T0) / 1000000 ))
  import -window "$WIN" "png24:$OUT/frames/$(printf %06d $MS).png"
  N=$((N+1))
  if [ $((MS - LAST)) -ge 1000 ]; then xdotool key --window "$WIN" F2 || true; LAST=$MS; fi
  sleep 0.3
done
sleep 3; pkill -f /usr/games/pokerth || true; sleep 2
echo "$N Bilder"
