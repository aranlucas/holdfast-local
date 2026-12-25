---
name: verify
description: Verify Holdfast by driving the production build in a headless browser. Add a receipt, check the return date, export the proof packet, back up, clear, restore and work offline. Use before shipping a change to extraction, dates, storage, backups or exports; skip for docs-only or test-only changes.
---

# Verify Holdfast

`pnpm run check:ci` covers the suites. This uses the built app like a person with a receipt. Use made-up receipts only. No secrets are needed.

Run every block from the repository root, in one bash or zsh shell. You need Node.js, pnpm, jq, perl, lsof and Google Chrome.

## Launch

The run builds a copy of your working tree in a temporary folder, with a temporary home folder and an empty environment. `.env` files are left out. Your checkout, its `.git`, `node_modules` and `dist` stay as they are. Portless serves the copy through a private proxy, so several runs can share the machine.

```sh
inside() { cd "${1:?run Launch first}" && shift && exec env -i PATH="$NODE_BIN:$PATH" HOME="$RUN/home" TMPDIR="${TMPDIR:-/tmp}" LANG=en_US.UTF-8 HUSKY=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 PORTLESS_STATE_DIR="$RUN/portless" PORTLESS_PORT="${PROXY_PORT:-}" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 "$@"; }
in_run() { (inside "$@"); }
sources() { (cd "${ROOT:?}" && git --no-optional-locks -c core.quotePath=false -c core.fsmonitor=false ls-files -co --exclude-standard | while IFS= read -r f; do case ${f##*/} in .env.example | .env.schema) ;; .env | .env.* | .dev.vars*) continue ;; esac; [ -f "$f" ] && echo "$f"; done); }
owner() { [ -n "$2" ] && [ "$(lsof -nP -t -iTCP:"$1" -sTCP:LISTEN | sort -u)" = "$2" ]; }
kin() { local p; echo "$1"; for p in $(pgrep -P "$1"); do kin "$p"; done; }
born() { echo $(ps -o lstart= -p "$1"); }
track() { local p g; [ -n "$1" ] && for p in $(kin "$1"); do for g in $(ps -o pgid= -p "$p"); do [ "$g" = "$(echo $(ps -o pgid= -p $$))" ] || grep -q "^$g " "$RUN/groups" || echo "$g $(born "$g")" >> "$RUN/groups"; done; done; }
living() { local g at; while read -r g at; do [ -n "$(born "$g")" ] && [ "$(born "$g")" != "$at" ] || { pgrep -g "$g" > /dev/null && echo "$g"; }; done < "${RUN:?}/groups"; }
launch() {
  [ -z "${RUN:-}" ] || { echo "RUN is set: clean up the earlier run first"; return 1; }
  ROOT=$PWD LAUNCHED= CHECKED= APP= PROXY_PORT= APP_PORT= NODE_BIN=$(dirname "$(node -p process.execPath)") EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)}
  RUN=$(mktemp -d "$(cd "${TMPDIR:-/tmp}" && pwd)/verify-holdfast.XXXXXX") && COPY=$RUN/app && : > "$RUN/groups" && mkdir -p "$COPY" "$RUN/home" "$EVIDENCE" || return 1
  sources > "$RUN/sources" && tar -cf "$RUN/copy.tar" -T "$RUN/sources" && tar -xf "$RUN/copy.tar" -C "$COPY" || return 1
  { in_run "$COPY" pnpm install --frozen-lockfile && in_run "$COPY" pnpm run build && (cd "$COPY/dist" && find . -type f -exec shasum {} + > "$RUN/dist.sha") && in_run "$COPY" npm install --prefix "$RUN/cli" @playwright/cli@0.1.27; } > "$EVIDENCE/build.log" 2>&1 < /dev/null || { tail -20 "$EVIDENCE/build.log"; return 1; }
  PROXY_PORT=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})')
  inside "$COPY" perl -e 'setpgrp; exec @ARGV' node_modules/.bin/portless run --no-worktree --name verify.holdfast node server.mjs > "$EVIDENCE/app.log" 2>&1 < /dev/null & APP=$!
  local i; for i in $(seq 60); do
    sleep 0.5; PROXY=$(cat "$RUN/portless/proxy.pid" 2> /dev/null); track "$APP"; track "$PROXY"; kill -0 "$APP" || break
    owner "$PROXY_PORT" "$PROXY" && in_run "$COPY" node_modules/.bin/portless list --json < /dev/null | jq -r '.routes[] | "\(.pid) \(.port) \(.url)"' > "$RUN/route" && read -r ROUTE_PID APP_PORT URL < "$RUN/route" && curl -sf "$URL/health" && LAUNCHED=$RUN && return
  done
  tail -20 "$EVIDENCE/app.log"; return 1
}
launch; echo " launch $?"; printf 'RUN=%q EVIDENCE=%q\n' "$RUN" "$EVIDENCE"
```

`ok launch 0` means the server answers. Anything else: read `build.log` and `app.log` in `$EVIDENCE`, clean up and stop. Keep the `RUN=` line: Clean up needs it in a new shell.

## Doctor

```sh
doctor() {
  local bad=0; CHECKED=
  check() { if eval "$2" > /dev/null 2>&1; then echo "ok      $1"; else echo "FAILED  $1"; bad=1; fi; }
  same() { local f; sources | cmp - "$RUN/sources" && while IFS= read -r f; do cmp "$ROOT/$f" "$COPY/$f" || return 1; done < "$RUN/sources"; }
  loopback() { local g p; ! for g in $(living); do for p in $(pgrep -g "$g"); do lsof -nP -a -p "$p" -iTCP -sTCP:LISTEN -Fn; done; done | grep '^n' | grep -v '^n127\.0\.0\.1:\|^n\[::1\]:'; }
  check "Launch passed" '[ -n "${LAUNCHED:-}" ] && [ "$LAUNCHED" = "$RUN" ]'
  check "app process is alive and owns the route" 'kill -0 "$APP" && [ "$ROUTE_PID" = "$APP" ]'
  check "proxy port is ours" 'owner "$PROXY_PORT" "$PROXY" && in_run "$COPY" node_modules/.bin/portless doctor'
  check "app port is ours" 'owner "$APP_PORT" "$(pgrep -P "$APP")"'
  check "servers listen on loopback only" loopback
  check "copy matches this checkout" same
  check "page is this build" 'curl -sf "$URL/" | cmp - "$COPY/dist/index.html"'
  check "built files are complete and unchanged" '(cd "$COPY/dist" && shasum -c "$RUN/dist.sha")'
  [ $bad = 0 ] && CHECKED=$RUN
}
doctor; echo "doctor $?"
```

Go on only after `doctor 0`: the helpers refuse to run without it. After you change a file, clean up and launch again.

## Drive

First run the helpers block in [features/README.md](features/README.md), which also lists each feature. Then run the files your change touches, or all four for a change to storage, the model or the build. Then try to break what you changed.

## Evidence

Screenshots, downloads and logs go to `$EVIDENCE`, outside the repository. Open every screenshot. Check the saved files as well as the screen: they are the proof a user would rely on.

## Clean up

Run this after every Launch, also a failed one. It stops the process groups this run recorded, so it works when the app, the proxy or the browser has already died. In a new shell, first paste the `RUN=` line that Launch printed.

```sh
kin() { local p; echo "$1"; for p in $(pgrep -P "$1"); do kin "$p"; done; }
born() { echo $(ps -o lstart= -p "$1"); }
track() { local p g; [ -n "$1" ] && for p in $(kin "$1"); do for g in $(ps -o pgid= -p "$p"); do [ "$g" = "$(echo $(ps -o pgid= -p $$))" ] || grep -q "^$g " "$RUN/groups" || echo "$g $(born "$g")" >> "$RUN/groups"; done; done; }
living() { local g at; while read -r g at; do [ -n "$(born "$g")" ] && [ "$(born "$g")" != "$at" ] || { pgrep -g "$g" > /dev/null && echo "$g"; }; done < "${RUN:?}/groups"; }
cleanup() {
  local g p s i; CHECKED=
  [ -n "${RUN:-}" ] && [ -f "$RUN/groups" ] || { echo "nothing was launched"; return 0; }
  [ -n "$(typeset -f cli)" ] && cli close
  for p in $(pgrep -f "$RUN/"); do track "$p"; done
  for s in TERM KILL; do
    for g in $(living); do kill -$s "-$g"; done
    for i in $(seq 20); do [ -z "$(living)" ] && break; sleep 0.5; done
  done
  [ -z "$(living)" ] || { echo "STILL RUNNING, process groups:" $(living); return 1; }
  [ -n "$PROXY_PORT" ] && lsof -nP -iTCP:"$PROXY_PORT,${APP_PORT:-$PROXY_PORT}" -sTCP:LISTEN && echo "that listener is not from this run: left alone"
  rm -rf "${RUN:?}"; unset RUN; ls "$EVIDENCE" && echo "no process left from this run, evidence: $EVIDENCE"
}
cleanup; echo "cleanup $?"; git --no-optional-locks status --short
```

The status must show only your own changes.

## Report

Give each step you ran, the output that proves it, and the evidence path. Say that Safari, Firefox, real phones, real calendar imports and the deployed site were not covered.
