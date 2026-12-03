FROM node:22-alpine

WORKDIR /app

# Prisma's query engine requires OpenSSL on Alpine.
RUN apk add --no-cache openssl

COPY package.json package-lock.json ./
RUN npm ci

COPY prisma ./prisma
COPY src ./src
COPY tsconfig.json tsconfig.build.json ./

RUN npx prisma generate && npm run build

ENV NODE_ENV=production
ENV PORT=7860

EXPOSE 7860

# Apply pending production migrations before accepting requests.
CMD ["sh", "-c", "npx prisma migrate deploy && npm run start"]
