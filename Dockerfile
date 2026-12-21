FROM node:24-bookworm-slim
WORKDIR /app
ENV PORT=8080 PUBLIC_DEMO=1 NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev
COPY --chown=node:node *.js *.jsx *.css ./
RUN chown node:node /app
USER node
EXPOSE 8080
CMD ["node","server.js"]
