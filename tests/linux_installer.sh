#!/usr/bin/env bash
set -euo pipefail

if (( EUID == 0 )); then
  echo "Run this installer regression test as a non-root user." >&2
  exit 1
fi

repo_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
work="$(mktemp -d)"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/bin" "$work/home" "$work/repo/packaging/linux" "$work/repo/src-tauri"
cp "$repo_root/packaging/linux/install.sh" "$work/repo/packaging/linux/install.sh"

# The copied installer only gets dirname and a recorder, never Cargo or install.
ln -s "$(type -P dirname)" "$work/bin/dirname"
cat > "$work/bin/cargo" <<'CARGO'
#!/bin/sh
printf '%s\n' "$*" >> "$CARGO_LOG"
exit 99
CARGO
chmod +x "$work/bin/cargo"

fail() {
  printf '%s\n' "$1" >&2
  cat "$work/stdout" "$work/stderr" >&2
  exit 1
}

check() {
  local option=$1 expected_status=$2 message=$3 stream=$4 status=0
  env -i PATH="$work/bin" HOME="$work/home" XDG_DATA_HOME="$work/home/data" \
    CARGO_LOG="$work/cargo.log" "$BASH" "$work/repo/packaging/linux/install.sh" "$option" \
    > "$work/stdout" 2> "$work/stderr" || status=$?

  [[ ! -e "$work/cargo.log" ]] || fail "$option unexpectedly invoked Cargo."
  [[ "$status" == "$expected_status" ]] || fail "$option exited $status (expected $expected_status)."
  grep -Fq -- "$message" "$work/$stream" || fail "$option did not print '$message' on $stream."
}

check --system 1 '--system install requires root' stderr
check --help 0 'Usage:' stdout
echo "Linux installer exits before invoking Cargo for unprivileged --system and --help."

# Exercise user installs entirely inside a temporary HOME with a mock binary.
mkdir -p "$work/repo/src-tauri/target/release" "$work/repo/src-tauri/icons"
cp "$repo_root/packaging/linux/com.ssdsentinel.desktop.desktop" "$work/repo/packaging/linux/"
cp "$repo_root/packaging/linux/com.ssdsentinel.desktop.metainfo.xml" "$work/repo/packaging/linux/"
cp "$repo_root/src-tauri/icons/32x32.png" "$repo_root/src-tauri/icons/128x128.png" "$repo_root/src-tauri/icons/icon.png" "$work/repo/src-tauri/icons/"
cat > "$work/repo/src-tauri/target/release/ssd-sentinel" <<'MOCK'
#!/bin/sh
printf '%s\n' "$0" "$@" > "$LAUNCH_LOG.tmp"
mv "$LAUNCH_LOG.tmp" "$LAUNCH_LOG"
MOCK
chmod +x "$work/repo/src-tauri/target/release/ssd-sentinel"
ln -s "$(type -P install)" "$work/bin/install"
# Keep GNU sed available so this regression test can also run against the original installer.
ln -s "$(type -P sed)" "$work/bin/sed"

check_user_install() {
  local name=$1 user_home=$2 data_home="$work/data-$1" desktop expected
  mkdir -p "$user_home" "$data_home"
  env -i PATH="$work/bin" HOME="$user_home" XDG_DATA_HOME="$data_home" \
    CARGO_LOG="$work/cargo.log" "$BASH" "$work/repo/packaging/linux/install.sh" --user \
    > "$work/stdout" 2> "$work/stderr" || fail "User install failed for $name."
  [[ ! -e "$work/cargo.log" ]] || fail "User install unexpectedly invoked Cargo."
  desktop="$data_home/applications/com.ssdsentinel.desktop.desktop"
  expected="$(printf 'Exec="%s/.local/bin/ssd-sentinel" %%U' "$user_home")"
  grep -Fxq -- "$expected" "$desktop" || fail "Wrong Exec entry for $name."
  if command -v gio >/dev/null 2>&1; then
    local marker="$work/launched"
    rm -f -- "$marker"
    LAUNCH_LOG="$marker" gio launch "$desktop" 'https://example.invalid/sentinel' \
      > "$work/stdout" 2> "$work/stderr" || fail "GIO could not launch $name."
    for _ in {1..30}; do
      [[ -f "$marker" ]] && break
      sleep 0.1
    done
    [[ -f "$marker" ]] || fail "Mock application did not run for $name."
    cmp -s "$marker" <(printf '%s\n' "$user_home/.local/bin/ssd-sentinel" 'https://example.invalid/sentinel') || fail "Wrong executable or arguments for $name."
  else
    echo "GIO unavailable; skipped launcher execution for $name."
  fi
}

check_user_install 'spaces and ampersand' "$work/Example User & Data"
check_user_install 'ordinary path' "$work/ordinary"
echo "Linux user installer writes a quoted executable path for ordinary and space/ampersand HOME paths."
