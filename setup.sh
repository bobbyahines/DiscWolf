#!/usr/bin/env sh

docker run -t -v /etc/komodo/repos/repo_scuba-discwolf:/app -w /app build_scuba-node-25:latest npm install
docker run -t -v /etc/komodo/repos/repo_scuba-discwolf:/app -w /app build_scuba-node-25:latest npm run build