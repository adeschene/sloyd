# Base images are pinned by exact tag AND digest (R17): a rebuild gives the same image, and moving to a newer one is a
# deliberate edit. To refresh: `docker buildx imagetools inspect <tag>` for the new digest, read the release notes
# (nginx: nginx.org/en/CHANGES, for Security items), rebuild, verify as DEPLOYMENT.local.md says.
# node only builds the bundle; nginx serves production, so its security releases are the ones to watch.
FROM node:24.22.3-alpine3.24@sha256:116b800c3754b440ee0aa3ed2f20f5bf3d99a554bfd9adeea09ea8017f6e85f5 AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.31.10-alpine3.24@sha256:7fc0fb4af7bf006aeb31aea88069976060f8f0a0a86b667126742cc17f4e31ae
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY security-headers.conf /etc/nginx/conf.d/security-headers.conf
EXPOSE 80
