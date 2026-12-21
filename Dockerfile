# syntax=docker/dockerfile:1.7

# Stage 1: build
FROM node:22-alpine AS builder
WORKDIR /app

# The repo's package-lock.json only lists Windows native binaries (rollup,
# esbuild, tailwind-oxide, lightningcss) and conflicts on typescript peers, so
# `npm ci` cannot build on Linux/Alpine. pnpm-lock.yaml is complete and in sync.
RUN corepack enable && corepack prepare pnpm@9.15.9 --activate

COPY package.json pnpm-lock.yaml ./
RUN --mount=type=cache,target=/root/.local/share/pnpm/store \
    pnpm install --frozen-lockfile --ignore-scripts

COPY . .

# Vite inlines these at build time. Never pass secrets (e.g. a Gemini key):
# everything VITE_* ends up readable in the shipped JavaScript.
ARG VITE_API_BASE_URL
ARG VITE_ENVIRONMENT=prd
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_ENVIRONMENT=$VITE_ENVIRONMENT \
    NODE_OPTIONS=--max-old-space-size=1700
RUN pnpm run build

# Stage 2: serve
FROM nginx:1.27-alpine

# Set up a secure, non-root user for Nginx
RUN touch /var/run/nginx.pid && \
    chown -R nginx:nginx /var/run/nginx.pid /var/cache/nginx /var/log/nginx

USER nginx

COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
