# Client image: build the Vite bundle, then serve it with nginx which also
# reverse-proxies /api to the server container (see deploy/nginx.conf).
# Build context is the repo root:
#   docker build -f client/Dockerfile -t finances-client .
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY shared/package.json ./shared/
COPY client/package.json ./client/
RUN npm install --workspace @finances/client --include-workspace-root
COPY shared/ ./shared/
COPY client/ ./client/
RUN npm run build --workspace @finances/client

FROM nginx:alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/client/dist /usr/share/nginx/html
EXPOSE 80
