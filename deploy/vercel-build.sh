#!/bin/sh
# Builds the Yalla Now web app from a pinned, public commit of github.com/ehabyani-oss/YallA-Now.
set -e
SHA=a3967ddefbd3c1c58eb2300ffc896fb186e51b52
rm -rf repo dist
mkdir repo
curl -fsSL "https://codeload.github.com/ehabyani-oss/YallA-Now/tar.gz/$SHA" | tar -xz -C repo --strip-components=1
cd repo/web
npm ci --no-audit --no-fund
npm run build
cp -r dist ../../dist
