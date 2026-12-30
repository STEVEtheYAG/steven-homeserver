FROM node:22-alpine
WORKDIR /app
COPY server ./server
COPY public ./public
ARG GIT_SHA=""
ARG BUILT_AT=""
ENV NODE_ENV=production DATA_DIR=/data PORT=8090 GIT_SHA=$GIT_SHA BUILT_AT=$BUILT_AT
USER node
EXPOSE 8090
HEALTHCHECK --interval=10s --timeout=4s --start-period=5s --retries=3 CMD ["node", "-e", "fetch('http://127.0.0.1:8090/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "server/index.js"]
