# --- Stage 1: Builder ---
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build
# Bundle server.ts to plain JS so tsx/TypeScript are not needed in production
RUN npx esbuild server.ts --bundle --platform=node --packages=external --format=esm --outfile=dist-server/server.mjs

# --- Stage 2: Minimal Production Runtime ---
FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/dist-server/server.mjs ./server.mjs

# Run as built-in non-root user
USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
    CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node", "server.mjs"]