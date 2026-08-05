# Server image. Build context is the repo root so the shared workspace is included.
#   docker build -f server/Dockerfile -t finances-server .
FROM node:20-alpine

WORKDIR /app

# Install with the workspace layout so @finances/shared resolves.
COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY server/package.json ./server/
RUN npm install --omit=dev --workspace @finances/server --include-workspace-root

COPY shared/ ./shared/
COPY server/ ./server/

ENV NODE_ENV=production
EXPOSE 4000
CMD ["node", "server/src/index.js"]
