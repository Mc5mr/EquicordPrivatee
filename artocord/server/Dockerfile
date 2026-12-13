FROM node:26-bookworm-slim
WORKDIR /app
COPY common ./common
COPY server ./server
RUN mkdir /app/private && chown -R node:node /app
USER node
ENV ARTOCORD_PRIVATE_DIR=/app/private
EXPOSE 17860
CMD ["node", "server/main.mjs"]
