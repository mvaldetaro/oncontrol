FROM node:22-alpine AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable
WORKDIR /app

FROM base AS build
ARG VITE_API_URL=http://localhost:3000
ENV VITE_API_URL=${VITE_API_URL}
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @oncontrol/web build

FROM base AS runtime
COPY --from=build /app /app
WORKDIR /app
EXPOSE 3001
CMD ["node", "apps/web/.output/server/index.mjs"]
