FROM node:22-alpine

WORKDIR /app

COPY server.js /app/server.js
COPY html/ /app/html/

ENV NODE_ENV=production
ENV PORT=80
ENV ANALYTICS_DATA_DIR=/app/data

EXPOSE 80

CMD ["node", "server.js"]
