# web 운영 이미지. 저장소 루트에서 빌드한다
# docker build -f apps/web/Dockerfile --build-arg VITE_API_URL=https://api.example.com/api/v1 -t salerent-web .
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web
COPY apps/web apps/web
ARG VITE_API_URL
ENV VITE_API_URL=$VITE_API_URL
RUN pnpm --filter web build
# CSP connect-src에 넣을 API 출처 (https://api.example.com/api/v1 → https://api.example.com)
RUN API_ORIGIN=$(node -p "new URL(process.env.VITE_API_URL).origin") \
    && sed "s|__API_ORIGIN__|$API_ORIGIN|" apps/web/nginx/default.conf > /app/default.conf

FROM nginx:1.29-alpine
COPY --from=build /app/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
