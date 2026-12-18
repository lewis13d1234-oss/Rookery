# Runs Rookery on any container host (Fly.io, Koyeb, Railway, Cloud Run, your own server...).
FROM node:22-slim
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY . .
ENV NODE_ENV=production ROOKERY_TRUST_PROXY=1 ROOKERY_DB=/data/rookery.db PORT=3000
RUN mkdir -p /data
VOLUME /data
EXPOSE 3000
CMD ["npm", "start"]
