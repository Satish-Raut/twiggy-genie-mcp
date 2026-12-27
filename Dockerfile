# Multi-stage production build for Twiggy Genie
FROM node:22-alpine AS builder
WORKDIR /app

COPY package*.json ./
RUN npm ci --no-audit --no-fund

COPY web/package*.json ./web/
RUN npm --prefix web ci --no-audit --no-fund

COPY server ./server
COPY web ./web
COPY twiggy_genie_v1 ./twiggy_genie_v1

RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

COPY package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

COPY --from=builder /app/server/dist ./server/dist
COPY --from=builder /app/web/dist ./web/dist
COPY --from=builder /app/twiggy_genie_v1 ./twiggy_genie_v1

RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/ready || exit 1

CMD ["node", "server/dist/index.js"]
