#!/bin/sh
# Builds the Yalla Now web app from a pinned, public commit of github.com/ehabyani-oss/YallA-Now.
set -e
SHA=e852bc8bc69671dc9b4d7c889757e6ca375c103d
rm -rf repo dist
mkdir repo
curl -fsSL "https://codeload.github.com/ehabyani-oss/YallA-Now/tar.gz/$SHA" | tar -xz -C repo --strip-components=1
cd repo/web
npm ci --no-audit --no-fund
npm run build
cp -r dist ../../dist
