FROM node:24-slim

RUN apt-get update -y && apt-get install -y openssl && rm -rf /var/lib/apt/lists/*

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

RUN DATABASE_URL="postgresql://user:password@localhost:5432/db" npx prisma generate --config prisma7.config.ts

CMD ["sh", "-c", "npm run migrate:deploy && npm run dev"]