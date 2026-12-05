#!/usr/bin/env bash
# Transcribe un audio (WhatsApp .opus, .m4a, .mp3, .mp4...) en español, local, sin subir nada a internet.
# Uso: docs/transcripciones/transcribir.sh "<ruta al audio>" <nombre-salida>
# Ej.: docs/transcripciones/transcribir.sh ~/Downloads/"WhatsApp Audio ....opus" abogado-2026-12-05
# Requisitos (Mac Apple Silicon): brew install ffmpeg && pip install mlx-whisper
set -euo pipefail
AUDIO="$1"; NOMBRE="$2"
DIR="$(cd "$(dirname "$0")" && pwd)"
TMP="$(mktemp -d)"
ffmpeg -loglevel error -y -i "$AUDIO" -ar 16000 -ac 1 "$TMP/audio.wav"
mlx_whisper "$TMP/audio.wav" --model mlx-community/whisper-large-v3-turbo --language es \
  --output-format json --output-dir "$TMP" >/dev/null
python3 - "$TMP/audio.json" "$DIR/$NOMBRE.crudo.md" <<'PY'
import json, sys
segs = json.load(open(sys.argv[1]))["segments"]
with open(sys.argv[2], "w") as f:
    for s in segs:
        m, sec = divmod(int(s["start"]), 60)
        f.write(f"**[{m:02d}:{sec:02d}]** {s['text'].strip()}  \n")
PY
rm -rf "$TMP"
echo "Listo: $DIR/$NOMBRE.crudo.md (revisar errores de reconocimiento y escribir el resumen en $NOMBRE.md)"
