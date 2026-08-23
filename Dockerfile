FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages ./packages
COPY examples ./examples
RUN npm install && npm run build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3870
COPY --from=build /app /app
COPY examples ./examples
EXPOSE 3870
CMD ["node", "packages/server/dist/index.js"]
