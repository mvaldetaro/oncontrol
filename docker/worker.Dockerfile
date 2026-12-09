FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @oncontrol/worker build

FROM base AS runtime
COPY --from=build /app /app
WORKDIR /app
CMD ["node", "apps/worker/dist/index.js"]
