#!/usr/bin/env bash
# Deploy origin/main on this server in one go; safe to re-run.
# Usage (from a laptop): ssh welltrash-prod '~/Welltrash/deploy.sh'  (HRIS: ~/hris.welltrash.com/deploy.sh)
set -euo pipefail

# Wrapped in a function so bash reads the whole script before `git pull` can replace this file.
main() {
    cd "$(dirname "$0")"
    local php="${PHP:-/opt/alt/php82/usr/bin/php}"

    git fetch -q origin main
    if [ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ]; then
        echo "Sudah versi terbaru: $(git log --oneline -1)"
    else
        local changed
        changed=$(git diff --name-only HEAD origin/main)
        # The server never builds: frontend changes must arrive with a committed public/build.
        # shortcut: only resources/js and resources/css count; new Tailwind classes in Blade are not detected.
        if grep -qE '^resources/(js|css)/' <<<"$changed" && ! grep -q '^public/build/' <<<"$changed"; then
            echo "BATAL: kode frontend berubah tapi public/build tidak ikut di-commit." >&2
            echo "Jalankan npm run build, commit lewat PR, lalu deploy lagi. Server tidak diubah." >&2
            exit 1
        fi
        if grep -qx 'composer.lock' <<<"$changed"; then
            echo "PERINGATAN: composer.lock berubah, jalankan composer install." >&2
        fi
        git pull -q --ff-only origin main
        echo "Ditarik: $(git log --oneline -1)"
    fi

    "$php" artisan migrate --force
    "$php" artisan optimize:clear >/dev/null
    "$php" artisan optimize >/dev/null
    echo "Deploy selesai."
}

main "$@"
