FROM node:22-alpine

WORKDIR /app

COPY package.json ./
COPY . .

ENV NODE_ENV=production
ENV PORT=5178
ENV DATA_DIR=/data

EXPOSE 5178

CMD ["npm", "start"]
