FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY studio/package*.json studio/
RUN npm --prefix studio ci
COPY studio/ studio/
RUN npm --prefix studio run build
FROM node:24-bookworm-slim
WORKDIR /app
COPY --from=build /app/studio/node_modules ./studio/node_modules
COPY --from=build /app/studio/dist ./studio/dist
COPY src/agent/query-cycle.ts ./src/agent/
COPY src/datasource/reporting.mjs ./src/datasource/
COPY studio/package.json studio/engine.js studio/server.js ./studio/
USER node
ENV STUDIO_HOST=0.0.0.0
EXPOSE 3000
CMD ["node","studio/server.js"]
