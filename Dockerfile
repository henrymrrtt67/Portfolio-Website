# ---- Stage 1: build the Astro frontend to static files ----
FROM node:22-alpine AS frontend
WORKDIR /build/frontend
COPY frontend/package*.json ./
RUN npm install --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

# ---- Stage 2: install backend production dependencies ----
FROM node:22-alpine AS backend-deps
WORKDIR /app
COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund

# ---- Stage 3: runtime image (Express serves the API + the static site) ----
FROM node:22-alpine
ENV NODE_ENV=production \
    PORT=3000 \
    STATIC_DIR=/app/public
WORKDIR /app

COPY --from=backend-deps /app/node_modules ./node_modules
COPY backend/ ./
COPY --from=frontend /build/frontend/dist ./public

# Run as the unprivileged user that ships with the node image
USER node
EXPOSE 3000
CMD ["node", "app.js"]
