# =============================================================================
# Stage 1: Vite frontend assets (VITE_* must be build-args — baked into JS)
# =============================================================================
FROM node:20-bookworm-slim AS frontend

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY vite.config.ts tsconfig.json tailwind.config.cjs postcss.config.cjs ./
COPY resources ./resources
COPY public ./public

# Public chain / Alchemy values are compiled into the browser bundle.
# Dokploy must pass these as Docker build-args (not only runtime env).
# Defaults = current Sepolia deploy; override after redeploying contracts.
ARG VITE_CHAIN_ID=11155111
ARG VITE_ALCHEMY_API_KEY=
ARG VITE_EMPIYA_P2P_ADDRESS=0x76E69285D4dED0E5959F219014D4a64fc612d9Be
ARG VITE_EMPIYA_PAYMENTS_ADDRESS=0x10C38D531d6C93E16ABc2f34b091a8E07B77C0de
ARG VITE_USDT_ADDRESS=0x2A51b5d05bbbDAB5A5746ed35C1A7708f7ADe6eD
ARG VITE_USDT_DECIMALS=6

ENV VITE_CHAIN_ID=$VITE_CHAIN_ID \
    VITE_ALCHEMY_API_KEY=$VITE_ALCHEMY_API_KEY \
    VITE_EMPIYA_P2P_ADDRESS=$VITE_EMPIYA_P2P_ADDRESS \
    VITE_EMPIYA_PAYMENTS_ADDRESS=$VITE_EMPIYA_PAYMENTS_ADDRESS \
    VITE_USDT_ADDRESS=$VITE_USDT_ADDRESS \
    VITE_USDT_DECIMALS=$VITE_USDT_DECIMALS

RUN npm run build

# =============================================================================
# Stage 2: FrankenPHP runtime (Laravel / PHP 8.3) + Node for operator scripts
# =============================================================================
FROM dunglas/frankenphp:1-php8.3 AS runner

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    git \
    gnupg \
    unzip \
    && curl -fsSL https://deb.nodesource.com/setup_20.x | bash - \
    && apt-get install -y --no-install-recommends nodejs \
    && rm -rf /var/lib/apt/lists/* \
    && node -v \
    && npm -v

ADD --chmod=0755 https://github.com/mlocati/docker-php-extension-installer/releases/latest/download/install-php-extensions /usr/local/bin/

# FrankenPHP's Debian image does not ship a usable libavif, so the installer
# would compile AV1 (cmake, nasm, meson, libaom) into /var/cache/apt/archives
# and fail the build when the host is short on disk. Profile photos only need
# JPEG/PNG/WebP. IPE_GD_WITHOUTAVIF skips that toolchain.
RUN IPE_GD_WITHOUTAVIF=1 install-php-extensions \
    bcmath \
    gd \
    gmp \
    intl \
    opcache \
    pdo_mysql \
    pcntl \
    sockets \
    zip \
    redis

RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY docker/uploads.ini $PHP_INI_DIR/conf.d/uploads.ini

WORKDIR /app

COPY --from=composer:2 /usr/bin/composer /usr/bin/composer

COPY . .
COPY --from=frontend /app/public/build ./public/build

# Operator script (scripts/empiya-operator.mjs) needs Node + ethers at runtime.
RUN npm ci --omit=dev --no-audit --no-fund \
    && test -f scripts/empiya-operator.mjs \
    && node --input-type=module -e "import('ethers').then(() => console.log('ethers ok'))"

ENV COMPOSER_ALLOW_SUPERUSER=1
RUN composer install \
    --no-dev \
    --optimize-autoloader \
    --no-interaction \
    --no-progress \
    --prefer-dist

RUN mkdir -p \
    storage/app/public \
    storage/framework/sessions \
    storage/framework/views \
    storage/framework/cache \
    storage/logs \
    bootstrap/cache \
    && chown -R www-data:www-data /app \
    && chmod -R 775 storage bootstrap/cache

COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=45s --retries=3 \
  CMD curl -f http://localhost:80/health || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
