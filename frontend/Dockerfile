FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
# Use --legacy-peer-deps just in case of Next.js version conflicts
RUN npm install --legacy-peer-deps
COPY . .
RUN npm run build
ENV NODE_ENV=production
EXPOSE 3000
CMD ["npm", "start"]
