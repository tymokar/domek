FROM oven/bun:1.4.3

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

COPY tsconfig.json bunfig.toml ./
COPY src ./src
COPY styles ./styles

RUN mkdir /data && chown bun:bun /data

ENV NODE_ENV=production
ENV PORT=3000
ENV DATABASE_PATH=/data/expenses.sqlite

USER bun

CMD ["bun", "run", "start"]
