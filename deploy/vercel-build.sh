#!/bin/sh
# Builds the Yalla Now web app from a pinned, public commit of github.com/ehabyani-oss/YallA-Now.
set -e
SHA=91df38abdd809a2b1b90c3785d70132b75fda94f
rm -rf repo dist
mkdir repo
curl -fsSL "https://codeload.github.com/ehabyani-oss/YallA-Now/tar.gz/$SHA" | tar -xz -C repo --strip-components=1
cd repo/web
npm ci --no-audit --no-fund
npm run build
cp -r dist ../../dist
