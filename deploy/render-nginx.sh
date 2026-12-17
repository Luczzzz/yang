#!/usr/bin/env bash
# Render an Nginx template from deploy/ by substituting __PUBLIC_IP__.
# Usage: deploy/render-nginx.sh <public-ip> <template-path>
# Prints the rendered configuration to stdout; install it on the server as
#   /etc/nginx/conf.d/yang.conf  (nginx.yang.conf / nginx.acme-bootstrap.conf)
# The real public IP stays out of the repository.
set -euo pipefail
if [ "$#" -ne 2 ]; then
  echo "usage: $0 <public-ip> <template-path>" >&2
  exit 2
fi
ip="$1"
template="$2"
if ! printf '%s' "$ip" | grep -Eq '^[0-9]{1,3}(\.[0-9]{1,3}){3}$'; then
  echo "public-ip must be an IPv4 address" >&2
  exit 2
fi
if [ ! -f "$template" ]; then
  echo "template not found: $template" >&2
  exit 2
fi
sed "s/__PUBLIC_IP__/${ip}/g" "$template"
