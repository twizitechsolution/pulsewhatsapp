FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/whatsapp/package.json packages/whatsapp/
COPY packages/ai/package.json packages/ai/
COPY apps/api/package.json apps/api/
COPY apps/worker/package.json apps/worker/

RUN npm install

COPY packages/shared packages/shared
COPY packages/db packages/db
COPY packages/whatsapp packages/whatsapp
COPY packages/ai packages/ai
COPY apps/api apps/api
COPY apps/worker apps/worker

RUN npm run build --workspace=packages/shared \
  && npm run build --workspace=packages/db \
  && npm run build --workspace=packages/whatsapp \
  && npm run build --workspace=packages/ai \
  && npm run build --workspace=apps/api \
  && npm run build --workspace=apps/worker

FROM node:20-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN apk add --no-cache openssl

COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/shared ./packages/shared
COPY --from=builder /app/packages/db ./packages/db
COPY --from=builder /app/packages/whatsapp ./packages/whatsapp
COPY --from=builder /app/packages/ai ./packages/ai
COPY --from=builder /app/apps/api ./apps/api
COPY --from=builder /app/apps/worker ./apps/worker

CMD ["node", "apps/worker/dist/index.js"]
