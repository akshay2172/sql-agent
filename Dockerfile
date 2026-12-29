FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY studio/package*.json ./
RUN npm ci
COPY studio/ .
RUN npm run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY studio/package.json studio/engine.js studio/server.js ./
USER node
ENV STUDIO_HOST=0.0.0.0
EXPOSE 3000
CMD ["node","server.js"]
