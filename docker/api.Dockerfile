FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS build
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @oncontrol/api build

FROM base AS runtime
COPY --from=build /app /app
WORKDIR /app
EXPOSE 3000
CMD ["node", "apps/api/dist/index.js"]
