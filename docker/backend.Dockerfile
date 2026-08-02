# Multi-stage production Dockerfile for Moneto Backend API
# Updated to include Prisma Client generation

# Stage 1: Dependencies
FROM node:20-alpine AS deps
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci

# Stage 2: Build + Prisma Generate
FROM node:20-alpine AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY backend/ ./
RUN npx prisma generate
RUN npm run build

# Stage 3: Production Runner
FROM node:20-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production

# Required by Prisma on Alpine
RUN apk add --no-cache \
    openssl \
    libc6-compat \
    curl

COPY backend/package*.json ./

RUN npm ci --omit=dev

COPY --from=builder /app/dist ./dist
COPY --from=builder /app/node_modules/.prisma ./node_modules/.prisma
COPY --from=builder /app/node_modules/@prisma ./node_modules/@prisma
COPY backend/prisma ./prisma

# Give ownership to the node user
RUN chown -R node:node /app

USER node

EXPOSE 5000

CMD ["node","dist/server.js"]
