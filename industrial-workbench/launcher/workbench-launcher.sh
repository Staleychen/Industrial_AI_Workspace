#!/usr/bin/env bash
set -euo pipefail

SELF_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

find_node() {
  if [ -n "${WB_NODE:-}" ] && [ -x "${WB_NODE}" ]; then
    echo "${WB_NODE}"
    return 0
  fi
  if command -v node >/dev/null 2>&1; then
    command -v node
    return 0
  fi
  for candidate in "/usr/local/bin/node" "/usr/bin/node" "${HOME}/.local/bin/node" "${HOME}/.local/share/nodejs/current/bin/node"; do
    if [ -x "${candidate}" ]; then
      echo "${candidate}"
      return 0
    fi
  done
  for candidate in "${HOME}"/.nvm/versions/node/*/bin/node "${HOME}"/.local/share/nodejs/node-*/bin/node; do
    if [ -x "${candidate}" ]; then
      echo "${candidate}"
      return 0
    fi
  done
  return 1
}

NODE_BIN="$(find_node || true)"
if [ -z "${NODE_BIN}" ]; then
  echo "未找到 Node.js（需要 22 或更高版本）。请安装 Node.js 后重试，或设置 WB_NODE=/path/to/node" >&2
  exit 1
fi

exec "${NODE_BIN}" "${SELF_DIR}/workbench-launcher.mjs" "$@"
