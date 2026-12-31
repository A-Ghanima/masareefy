FROM node:22-alpine
WORKDIR /app
COPY *.js package.json ./
COPY public ./public
RUN mkdir /data && chown node:node /data
ENV DATA_DIR=/data NODE_ENV=production
USER node
EXPOSE 3000
HEALTHCHECK --interval=60s --timeout=5s CMD wget -qO- http://127.0.0.1:3000/ >/dev/null || exit 1
CMD ["node","server.js"]
