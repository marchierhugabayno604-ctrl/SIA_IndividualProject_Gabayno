#!/usr/bin/env sh
set -e
cd /var/www/html

# Install vendor deps if missing (named volume, fast Linux FS).
if [ ! -f vendor/autoload.php ]; then
  echo "[entrypoint] Installing Composer dependencies..."
  composer install --no-interaction --prefer-dist --no-progress
fi

# Ensure .env and app key.
[ -f .env ] || cp .env.example .env
if ! grep -q '^APP_KEY=base64' .env; then
  echo "[entrypoint] Generating application key..."
  php artisan key:generate --force
fi

# Cache routes, config, views, events — biggest single speed win.
php artisan optimize --quiet 2>/dev/null || true

exec "$@"
