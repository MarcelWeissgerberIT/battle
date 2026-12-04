#!/bin/zsh
# Verkleinert die Higgsfield-Originale für den Browser (JPEG) und kopiert die Musik.
cd "${0:A:h}/../.."
mkdir -p public/assets/art public/assets/music
for f in assets-src/art/unit__*.png assets-src/art/hero__*.png assets-src/art/misc__keeper.png; do
  b=${${f:t:r}#*__}
  ffmpeg -hide_banner -loglevel error -y -i "$f" -vf scale=448:448:flags=lanczos -q:v 4 "public/assets/art/$b.jpg"
done
ffmpeg -hide_banner -loglevel error -y -i assets-src/art/misc__title.png -vf scale=1920:-2:flags=lanczos -q:v 4 public/assets/art/title.jpg
for m in menu shop combat; do
  ffmpeg -hide_banner -loglevel error -y -i assets-src/music/$m.mp3 -b:a 128k -ac 2 public/assets/music/$m.mp3
done
du -sh public/assets/art public/assets/music
