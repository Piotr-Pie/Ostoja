#!/bin/bash
# ./test/uruchom.sh ochrona|dzwiek|siec   (Xvfb i osobna, wirtualna karta dźwiękowa)
cd "$(dirname "$0")/.."
D=$(mktemp -d); export XDG_RUNTIME_DIR=$D OSTOJA_DANE=$D/dane HOME=$D
if [ "$1" = dzwiek ]; then
  mkdir -p $D/.config/pulse; printf 'default-sample-rate = 48000\nalternate-sample-rate = 48000\n' > $D/.config/pulse/daemon.conf
  pulseaudio -n --daemonize=no --exit-idle-time=-1 --load=module-native-protocol-unix --load="module-null-sink sink_name=t rate=48000" 2>/dev/null & P=$!
  sleep 1; export PULSE_SERVER=unix:$D/pulse/native
fi
E=1360x860; [ "$SKALA" = 2 ] && { E=2720x1720; O=--force-device-scale-factor=2; }
timeout ${LIMIT:-75} xvfb-run -a -s "-screen 0 ${E}x24" node_modules/electron/dist/electron --lang=pl $O test/$1.js 2>&1 | grep -v -E '^$|dbus|gpu|GL|vaapi|Vulkan|viz_main|x11|XGetWindow'
W=${PIPESTATUS[0]}; [ -n "$P" ] && kill $P; rm -rf "$D"; exit $W
