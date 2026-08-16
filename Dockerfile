FROM node:24-alpine AS base

FROM base AS builder
# Install necessary build dependencies
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
# Install all dependencies (including devDependencies needed for build)
RUN npm ci
COPY . .
# Build the Next.js frontend and API
RUN npm run build
# Compile the background worker from TS to native JS
RUN npm run build:worker

# Prune massive devDependencies (like Playwright) to reduce image size by ~600MB
RUN npm prune --omit=dev
# Remove Next.js build cache to save another ~150MB+
RUN rm -rf .next/cache

FROM base AS runner
WORKDIR /app

# Install all runtime dependencies required by the Worker
RUN apk add --no-cache \
    iputils \
    bind-tools \
    arp-scan \
    curl \
    libstdc++ \
    gcompat \
    tar

# Install Ookla Speedtest CLI
RUN curl -s https://install.speedtest.net/app/cli/ookla-speedtest-1.2.0-linux-x86_64.tgz | tar -xz -C /usr/local/bin speedtest || true

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# Copy the pruned application from the builder stage
COPY --from=builder /app ./

# Ensure helper scripts are executable
RUN chmod +x /app/scripts/*.sh 2>/dev/null || true

# Ensure the container listens on port 3000 internally
EXPOSE 3000
ENV PORT=3000

# The default command runs the Next.js web app.
CMD ["npm", "start"]
