#!/usr/bin/env sh

docker run -v /etc/komodo/repos/repo_scuba-discwolf build_scuba-node-25:latest /bin/sh -C "npm install"
docker run -v /etc/komodo/repos/repo_scuba-discwolf build_scuba-node-25:latest /bin/sh -C "npm run build"