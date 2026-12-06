# The development image: Node and nothing else, with the project mounted
# into it, so that node_modules and build/ are made by the same Node that
# runs them, whatever the host has. For example:
#
#   podman build -t iw4x-website-dev -f dev.Dockerfile .
#   podman run --rm -it --userns=keep-id -e HOME=/tmp -p 4567:4567 \
#     -v "$PWD":/usr/src/app:z iw4x-website-dev ./website dev
#
# Note that it is development by default, for ./website dev. A production
# build in it needs -e NODE_ENV=production.

ARG NODE_IMAGE=docker.io/library/node:26.14.0-trixie-slim

FROM ${NODE_IMAGE}

ENV NODE_ENV=development \
    NPM_CONFIG_UPDATE_NOTIFIER=false \
    NPM_CONFIG_FUND=false \
    NPM_CONFIG_AUDIT=false

WORKDIR /usr/src/app/

EXPOSE 4567
