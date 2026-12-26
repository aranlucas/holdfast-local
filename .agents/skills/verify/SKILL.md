---
name: verify
description: Verify Holdfast by driving the production build in a headless browser. Add a receipt, check the return date, export the proof packet, back up, clear, restore and work offline. Use before shipping a change to extraction, dates, storage, backups or exports; skip for docs-only or test-only changes.
---

# Verify Holdfast

`pnpm run check:ci` covers the suites. This uses the built app like a person with a receipt. Use made-up receipts only. No secrets are needed.

Run every block from the repository root, in one bash or zsh shell. You need Node.js, pnpm, jq, perl, lsof and Google Chrome.

## Launch

The run builds a copy of your working tree in a temporary folder, with a temporary home folder and an empty environment. `.env` files are left out. Your checkout, its `.git`, `node_modules` and `dist` stay as they are. Portless serves the copy through a private proxy, so several runs can share the machine.

Define this check first. It checks the run and evidence directories, then matches each PID by start time, command and working directory. A temporary loopback listener checks that inspection works. Keep it defined for Clean up.

```sh
verify_run() {
  LC_ALL=C node - "${RUN:-}" "${EVIDENCE:-}" "$1" "${APP:-}" "${APP_PORT:-}" "${PROXY:-}" "${PROXY_PORT:-}" "${2:-}" <<'JS'
const fs = require('fs'), assert = require('assert'), exec = require('child_process').execFileSync
const [run, ev, mode, app, port, proxy, front, browser] = process.argv.slice(2)
const file = run+'/.verify-run', dir = run+'/app', name = require('path').basename(run)
const key = [run, ev].map(p => { assert(p && fs.realpathSync(p) === p && fs.statSync(p).isDirectory()); return [p, fs.statSync(p).ino] })
assert(/^verify-holdfast\.[a-zA-Z0-9]{6}$/.test(name) && ev !== run && !ev.startsWith(run+'/'))
if (mode === 'init') { fs.writeFileSync(file, JSON.stringify({key, saved:{}, ports:[]}), {flag:'wx'}); process.exit() }
const read = path => { const s = fs.lstatSync(path); assert(s.isFile() && s.nlink === 1); return fs.readFileSync(path,'utf8').trim() }
const state = JSON.parse(read(file)), {saved, ports} = state
assert.deepStrictEqual(state.key, key)
const inspect = (cmd,...args) => exec(cmd,args,{encoding:'utf8',maxBuffer:16e6})
const probe = require('net').createServer().listen(0,'127.0.0.1', () => {
  const ps = new Map(), cwd = new Map(), live = new Set()
  for (const [,p,parent,id,cmd] of inspect('ps','-axww','-o','pid=,ppid=,lstart=,command=').matchAll(/^ *(\d+) +(\d+) +(.{24}) +(.+)$/gm)) ps.set(p,{parent,id,cmd})
  function files(...args) {
    let p,fd
    return inspect('lsof','-nP',...args,'-Fpn').split('\n').flatMap(line => {
      if (line.startsWith('p')) p = line.slice(1)
      if (line.startsWith('f')) fd = line.slice(1)
      return line.startsWith('n') ? [[p,line.slice(1),fd]] : []
    })
  }
  const opened = files('-a','-u',String(process.getuid()),'-d','cwd,1,2')
  for (const [p,path,fd] of opened) if (fd === 'cwd') cwd.set(p,path)
  const sockets = files('-iTCP','-sTCP:LISTEN')
  const owns = (pid,num) => sockets.some(([p,addr]) => p === pid && addr === '127.0.0.1:'+num)
  assert(owns(String(process.pid),probe.address().port))
  probe.close()
  for (const p of [process.pid,process.ppid].map(String)) assert(ps.has(p) && cwd.get(p) === process.cwd())
  // A missing row only means stopped if the kernel agrees.
  for (const [p,identity] of Object.entries(saved)) {
    assert(/^[1-9]\d*$/.test(p))
    if (!ps.has(p) || !cwd.has(p)) { try { process.kill(+p,0) } catch(e) { if (e.code === 'ESRCH') continue; throw e } throw Error('Incomplete inspection') }
    const {id,cmd} = ps.get(p)
    assert(cwd.get(p)?.startsWith(run+'/') || (p === state.browser && cwd.get(p) === ev))
    assert(identity === JSON.stringify([id,cmd,cwd.get(p)]),'Process changed')
    live.add(p)
  }
  // Recover an interrupted launch from its private PID files.
  for (const [p,{cmd,id}] of ps) {
    if (cwd.get(p) === dir && cmd.match(/\/(?:portless|portless\/dist\/cli\.js) run --no-worktree --name verify\.holdfast /)) { assert(read(run+'/started.pid') === p+' '+id); live.add(p); state.app = p }
    if (cwd.get(p) === dir && cmd.match(/\/(?:portless|portless\/dist\/cli\.js) proxy start --foreground /)) { assert(read(run+'/portless/proxy.pid') === p); live.add(p); state.proxy = p }
    if (cwd.get(p) === ev && cmd.replace(/^node /,process.execPath+' ') === process.execPath+' '+run+'/cli/node_modules/playwright-core/lib/entry/cliDaemon.js '+name) { live.add(p); state.browser = p }
  }
  for (const p of live) for (const [child,row] of ps) if (row.parent === p && cwd.get(child)?.startsWith(run+'/')) live.add(child)
  for (const [p,path] of opened) if (path === run || path.startsWith(run+'/') || path === ev+'/app.log') assert(live.has(p),'Unknown process using run')
  const known = new Set(live)
  for (const p of known) for (const [child,row] of ps) if (row.parent === p) known.add(child)
  for (const [p,{cmd}] of ps) if (cmd.includes(run+'/')) assert(known.has(p),'Unknown process referencing run')
  if (app && state.app) assert(app === state.app)
  if (proxy && state.proxy) assert(proxy === state.proxy)
  const requested = [port,front].filter(Boolean)
  if (mode === 'record') state.ports = requested
  else if (ports.length && requested.length) assert.deepStrictEqual(requested,ports)
  for (const [p,addr] of sockets) {
    if (live.has(p)) assert(/^(127\.0\.0\.1|\[::1\]):/.test(addr))
    if (state.ports.includes(addr.split(':').pop())) assert(live.has(p),'Port taken')
  }
  if (['record','doctor','close','browser'].includes(mode)) {
    assert(app && app === state.app && live.has(app) && port && [...live].some(p => ps.get(p).parent === app && owns(p,port)))
    assert(proxy && proxy === state.proxy && live.has(proxy) && owns(proxy,front))
  }
  if (mode === 'browser') assert(browser && browser === state.browser && live.has(browser))
  if (mode === 'empty') { console.log(live.size); return }
  if (['record','browser','stop'].includes(mode)) {
    for (const p of live) saved[p] = JSON.stringify([ps.get(p).id,ps.get(p).cmd,cwd.get(p)])
    fs.writeFileSync(file,JSON.stringify(state))
  }
  if (mode === 'close' && live.has(state.browser)) console.log(state.browser)
  if (mode === 'stop') for (const p of live) if (!live.has(ps.get(p).parent)) process.kill(+p)
})
JS
}
```

```sh
inside() { cd "${1:?run Launch first}" && shift && exec env -i PATH="$NODE_BIN:$PATH" HOME="$RUN/home" TMPDIR="${TMPDIR:-/tmp}" LANG=en_US.UTF-8 HUSKY=0 COREPACK_ENABLE_DOWNLOAD_PROMPT=0 PORTLESS_STATE_DIR="$RUN/portless" PORTLESS_PORT="${PROXY_PORT:-}" PORTLESS_HTTPS=0 PORTLESS_SYNC_HOSTS=0 "$@"; }
in_run() { (inside "$@"); }
sources() { (cd "${ROOT:?}" && git --no-optional-locks -c core.quotePath=false -c core.fsmonitor=false ls-files -co --exclude-standard | while IFS= read -r f; do case ${f##*/} in .env.example | .env.schema) ;; .env | .env.* | .dev.vars*) continue ;; esac; [ -f "$f" ] && echo "$f"; done); }
owner() { local p; [ -n "$1" ] && [ -n "$2" ] && p=$(lsof -nP -t -iTCP:"$1" -sTCP:LISTEN) && [ "$p" = "$2" ]; }
launch() {
  CHECKED= LAUNCHED=
  [ -z "${RUN:-}" ] || { echo "RUN is set: clean up the earlier run first"; return 1; }
  ROOT=$PWD APP= PROXY= PROXY_PORT= APP_PORT= NODE_BIN=$(dirname "$(node -p process.execPath)")
  EVIDENCE=${VERIFY_EVIDENCE:-$(mktemp -d)} && [ -n "$EVIDENCE" ] && [ ! -L "$EVIDENCE" ] && mkdir -p "$EVIDENCE" && EVIDENCE=$(cd "$EVIDENCE" && pwd -P) || return 1
  local tmp; tmp=$(cd "${TMPDIR:-/tmp}" && pwd -P) && [ -n "$tmp" ] || return 1
  RUN=$(mktemp -d "$tmp/verify-holdfast.XXXXXX") && verify_run init || return 1
  printf 'RUN=%q EVIDENCE=%q\n' "$RUN" "$EVIDENCE"
  COPY=$RUN/app; mkdir "$COPY" "$RUN/home" || return 1
  sources > "$RUN/sources" && tar -cf "$RUN/copy.tar" -T "$RUN/sources" && tar -xf "$RUN/copy.tar" -C "$COPY" || return 1
  { in_run "$COPY" pnpm install --frozen-lockfile && in_run "$COPY" pnpm run build && (cd "$COPY/dist" && find . -type f -exec shasum {} + > "$RUN/dist.sha") && in_run "$COPY" npm install --prefix "$RUN/cli" @playwright/cli@0.1.27; } > "$EVIDENCE/build.log" 2>&1 < /dev/null || { tail -20 "$EVIDENCE/build.log"; return 1; }
  PROXY_PORT=$(node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})') && [ -n "$PROXY_PORT" ] || return 1
  inside "$COPY" perl -e 'setpgrp; $ENV{LC_ALL}="C"; open my $f, ">", shift or die; my $at=qx(ps -p $$ -o lstart=); die if $? or $at !~ /\S/; print $f "$$ $at"; close $f or die; exec @ARGV' "$RUN/started.pid" node_modules/.bin/portless run --no-worktree --name verify.holdfast node server.mjs > "$EVIDENCE/app.log" 2>&1 < /dev/null & APP=$!
  local i; for i in $(seq 60); do
    sleep 0.5; PROXY=$(cat "$RUN/portless/proxy.pid" 2> /dev/null); kill -0 "$APP" || break
    owner "$PROXY_PORT" "$PROXY" && in_run "$COPY" node_modules/.bin/portless list --json < /dev/null | jq -r '.routes[] | "\(.pid) \(.port) \(.url)"' > "$RUN/route" && read -r ROUTE_PID APP_PORT URL < "$RUN/route" && curl -m 10 -sf "$URL/health" && { verify_run record && LAUNCHED=$RUN; return; }
  done
  tail -20 "$EVIDENCE/app.log"; return 1
}
launch && echo " launch 0" || { echo "launch failed"; false; }
```

`ok launch 0` means the server answers. Anything else: read `build.log` and `app.log` in `$EVIDENCE`, clean up and stop. Keep the `RUN=` line: Clean up needs it in a new shell.

## Doctor

```sh
doctor() {
  local bad=0; CHECKED=
  check() { if eval "$2" > /dev/null 2>&1; then echo "ok      $1"; else echo "FAILED  $1"; bad=1; fi; }
  same() { local f; sources | cmp - "$RUN/sources" && while IFS= read -r f; do cmp "$ROOT/$f" "$COPY/$f" || return 1; done < "$RUN/sources"; }
  [ "$COPY" = "$RUN/app" ] && verify_run doctor || return 1
  check "Launch passed" '[ -n "${LAUNCHED:-}" ] && [ "$LAUNCHED" = "$RUN" ]'
  check "app process is alive and owns the route" 'kill -0 "$APP" && [ "$ROUTE_PID" = "$APP" ]'
  check "proxy port is ours" 'owner "$PROXY_PORT" "$PROXY" && in_run "$COPY" node_modules/.bin/portless doctor'
  check "app port is ours" 'owner "$APP_PORT" "$(pgrep -P "$APP")"'
  check "copy matches this checkout" same
  check "page is this build" 'curl -m 10 -sf "$URL/" | cmp - "$COPY/dist/index.html"'
  check "built files are complete and unchanged" '(cd "$COPY/dist" && shasum -c "$RUN/dist.sha")'
  [ $bad = 0 ] && CHECKED=$RUN
}
doctor && echo "doctor 0" || { echo "doctor failed"; false; }
```

Go on only after `doctor 0`: the helpers refuse to run without it. After you change a file, clean up and launch again.

## Drive

First run the helpers block in [features/README.md](features/README.md), which also lists each feature. Then run the files your change touches, or all four for a change to storage, the model or the build. Then try to break what you changed.

## Evidence

Screenshots, downloads and logs go to `$EVIDENCE`, outside the repository. Open every screenshot. Check the saved files as well as the screen: they are the proof a user would rely on.

## Clean up

Run even after a failed Launch. In a new shell, paste the first function block and the printed `RUN=` line. If inspection fails or a port has changed hands, keep the run and retry after checking the failure.

```sh
cleanup() {
  local i count; CHECKED= LAUNCHED=
  verify_run stop || return 1
  for i in {1..20}; do
    sleep 0.25
    count=$(verify_run empty) || return 1
    if [ "$count" = 0 ]; then
      rm -rf "${RUN:?}" && [ -d "$EVIDENCE" ] || return 1
      unset RUN APP APP_PORT PROXY PROXY_PORT
      echo "evidence: $EVIDENCE"; return 0
    fi
  done
  return 1
}
cleanup && git --no-optional-locks status --short
```

The status must show only your own changes.

## Report

Give each step you ran, the output that proves it, and the evidence path. Say that Safari, Firefox, real phones, real calendar imports and the deployed site were not covered.
