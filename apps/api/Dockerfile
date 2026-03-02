FROM node:20-slim

# Install Playwright system dependencies
RUN apt-get update && apt-get install -y \
    libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 \
    libcups2 libdrm2 libxkbcommon0 libxcomposite1 libxdamage1 \
    libxfixes3 libxrandr2 libgbm1 libpango-1.0-0 libcairo2 \
    libasound2 libatspi2.0-0 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy root workspace files
COPY package.json package-lock.json ./
COPY packages/types/package.json packages/types/
COPY apps/api/package.json apps/api/

# Install dependencies
RUN npm ci --workspace=packages/types --workspace=apps/api

# Copy source
COPY packages/types/ packages/types/
COPY apps/api/ apps/api/

# Build types and API
RUN npm run build -w packages/types
RUN npm run build -w apps/api

# Install Playwright browsers
RUN npx playwright install chromium

# Copy templates and data to dist
RUN cp -r apps/api/src/templates apps/api/dist/templates
RUN cp -r apps/api/data apps/api/data

EXPOSE 3001

CMD ["node", "apps/api/dist/server.js"]
