FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production

COPY package.json ./
COPY server ./server
COPY lib ./lib

USER node
EXPOSE 8080

CMD ["node", "server/index.mjs"]
