#!/usr/bin/env sh

docker exec -it build_scuba-node-25:latest /bin/sh -C "npm install"
docker exec -it build_scuba-node-25:latest /bin/sh -C "npm run build"