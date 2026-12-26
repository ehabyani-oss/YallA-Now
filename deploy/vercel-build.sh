#!/bin/sh
# Builds the Yalla Now web app from a pinned, public commit of github.com/ehabyani-oss/YallA-Now.
set -e
SHA=1f090729fbdeee8fa9e6800f4da05ae4f7f1c634
rm -rf repo dist
mkdir repo
curl -fsSL "https://codeload.github.com/ehabyani-oss/YallA-Now/tar.gz/$SHA" | tar -xz -C repo --strip-components=1
cd repo/web
npm ci --no-audit --no-fund
npm run build
cp -r dist ../../dist
