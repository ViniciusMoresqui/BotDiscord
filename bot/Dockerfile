# Estágio 1: Build (TypeScript -> JavaScript)
FROM node:20-alpine AS builder

WORKDIR /usr/src/app

COPY package*.json ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src

RUN npm run build
RUN npm prune --omit=dev

# Estágio 2: Imagem final de produção (leve e otimizada para servidor de 4 GB RAM)
FROM node:20-alpine

WORKDIR /usr/src/app

ENV NODE_ENV=production

COPY package*.json ./
COPY --from=builder /usr/src/app/node_modules ./node_modules
COPY --from=builder /usr/src/app/dist ./dist

# Executa com usuário não-root por segurança
USER node

# Executa em JS compilado com heap controlado para evitar estouro de memória
CMD ["node", "--max-old-space-size=256", "dist/index.js"]
