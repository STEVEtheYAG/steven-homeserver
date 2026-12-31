FROM node:22-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
RUN chmod -R a+rX /app
CMD ["node", "server.js"]
