# --- Build Stage ---
FROM node:22-bookworm-slim AS builder
WORKDIR /app

# better-sqlite3 コンパイル用ツール
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm install

COPY . .
# フロントエンドとバックエンドをビルド
RUN npm run build

# --- Production Stage ---
FROM node:22-bookworm-slim
WORKDIR /app

COPY --from=builder /app/package*.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist

RUN mkdir -p /app/data
EXPOSE 3000

CMD ["node", "dist/server/index.js"]