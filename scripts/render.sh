#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

PROJECTS_DIR="src/projects"
OUT_DIR="out"

usage() {
  cat <<'EOF'
用法:
  ./scripts/render.sh                 渲染全部
  ./scripts/render.sh all             渲染全部
  ./scripts/render.sh <composition>   渲染单个，例如 MegaMoE
  ./scripts/render.sh <category>      渲染分类，例如 framework / algorithm
  ./scripts/render.sh --list          列出分类与 composition
  ./scripts/render.sh -h | --help     显示帮助

环境变量:
  REMOTION_BROWSER_EXECUTABLE  指定 Chrome/Chromium 可执行文件路径
EOF
}

# 约定：每个动画的 index.tsx 使用字面量 id: "<CompositionId>"
ids_in_dir() {
  local dir="$1"
  grep -rhoE --include='index.tsx' 'id: "[^"]+"' "$dir" \
    | sed -E 's/.*id: "([^"]+)".*/\1/' \
    | sort
}

list_categories() {
  find "$PROJECTS_DIR" -mindepth 1 -maxdepth 1 -type d -exec basename {} \; \
    | sort \
    | grep -v '^_' || true
}

contains() {
  local needle="$1"
  shift
  local item
  for item in "$@"; do
    [[ "$item" == "$needle" ]] && return 0
  done
  return 1
}

CATEGORIES=()
while IFS= read -r category; do
  [[ -n "$category" ]] && CATEGORIES+=("$category")
done < <(list_categories)

ALL_IDS=()
for category in ${CATEGORIES[@]+"${CATEGORIES[@]}"}; do
  while IFS= read -r id; do
    [[ -n "$id" ]] && ALL_IDS+=("$id")
  done < <(ids_in_dir "$PROJECTS_DIR/$category")
done

BROWSER_ARGS=()
if [[ -n "${REMOTION_BROWSER_EXECUTABLE:-}" ]]; then
  BROWSER_ARGS=(--browser-executable="$REMOTION_BROWSER_EXECUTABLE")
else
  for candidate in google-chrome-stable google-chrome chromium chromium-browser; do
    if command -v "$candidate" >/dev/null 2>&1; then
      BROWSER_ARGS=(--browser-executable="$(command -v "$candidate")")
      break
    fi
  done
fi

render_one() {
  local id="$1"
  local cmd=(node node_modules/.bin/remotion render src/index.ts "$id" "$OUT_DIR/$id.mp4" --overwrite)
  if (( ${#BROWSER_ARGS[@]} > 0 )); then
    cmd+=("${BROWSER_ARGS[@]}")
  fi
  echo "==> 渲染 $id"
  "${cmd[@]}"
}

render_many() {
  local id
  while IFS= read -r id; do
    [[ -n "$id" ]] && render_one "$id"
  done
}

target="${1:-all}"

case "$target" in
  -h | --help)
    usage
    ;;
  --list)
    for category in ${CATEGORIES[@]+"${CATEGORIES[@]}"}; do
      echo "[$category]"
      while IFS= read -r id; do
        [[ -n "$id" ]] && echo "  $id"
      done < <(ids_in_dir "$PROJECTS_DIR/$category")
    done
    ;;
  all)
    mkdir -p "$OUT_DIR"
    printf '%s\n' "${ALL_IDS[@]}" | render_many
    ;;
  *)
    if (( ${#CATEGORIES[@]} > 0 )) && contains "$target" "${CATEGORIES[@]}"; then
      mkdir -p "$OUT_DIR"
      ids_in_dir "$PROJECTS_DIR/$target" | render_many
    elif (( ${#ALL_IDS[@]} > 0 )) && contains "$target" "${ALL_IDS[@]}"; then
      mkdir -p "$OUT_DIR"
      render_one "$target"
    else
      echo "未知的 composition 或分类: $target" >&2
      echo >&2
      usage >&2
      exit 1
    fi
    ;;
esac
