# syntax=docker/dockerfile:1.7

# -------- Base deps --------
FROM node:20-alpine AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.12.3 --activate
WORKDIR /app

# -------- Builder --------
FROM base AS builder
WORKDIR /app

# Install OS deps if needed later (git, openssl etc.)
RUN apk add --no-cache libc6-compat

# Copy root files to preserve monorepo structure if referenced
COPY package.json package-lock.json* pnpm-lock.yaml* ./
COPY signalist_stock-tracker-app/package.json ./signalist_stock-tracker-app/

# Use npm ci for reproducible installs (project uses package-lock.json)
RUN --mount=type=cache,target=/root/.npm \
    npm ci --prefix signalist_stock-tracker-app

# Copy source
COPY signalist_stock-tracker-app ./signalist_stock-tracker-app

# Build
ENV NODE_ENV=production
RUN --mount=type=cache,target=/root/.npm \
    npm run build --prefix signalist_stock-tracker-app

# -------- Runner (production) --------
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

# Create non-root user
RUN addgroup -S nextjs && adduser -S nextjs -G nextjs

# Copy only necessary build artifacts and production deps
COPY --from=builder /app/signalist_stock-tracker-app/.next ./signalist_stock-tracker-app/.next
COPY --from=builder /app/signalist_stock-tracker-app/public ./signalist_stock-tracker-app/public
COPY --from=builder /app/signalist_stock-tracker-app/package.json ./signalist_stock-tracker-app/package.json
COPY --from=builder /app/signalist_stock-tracker-app/next.config.ts ./signalist_stock-tracker-app/next.config.ts
COPY --from=builder /app/signalist_stock-tracker-app/.next/standalone ./signalist_stock-tracker-app/.next/standalone
COPY --from=builder /app/signalist_stock-tracker-app/.next/static ./signalist_stock-tracker-app/.next/static

# Install only prod deps in runner
RUN --mount=type=cache,target=/root/.npm \
    npm ci --omit=dev --prefix signalist_stock-tracker-app

USER nextjs
EXPOSE 3000
ENV PORT=3000

WORKDIR /app/signalist_stock-tracker-app

CMD ["npm","run","start"]


