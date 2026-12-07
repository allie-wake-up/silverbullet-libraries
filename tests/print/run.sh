#!/usr/bin/env bash
# Runs the Print engine unit tests in headless Chromium.
set -u
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PORT="${PORT:-$(python3 -c 'import socket; s=socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')}"
cd "$ROOT"
# The tests import the TypeScript sources; bundle them for the browser.
node tests/print/bundle.mjs || { echo "DONE 1 failed (bundle)"; exit 1; }
# http.server's default listen backlog (5) refuses connections when Chromium
# fetches the module graph in parallel, so serve with a larger one.
python3 -c '
import sys, functools, http.server
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 128
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=".")
Server(("127.0.0.1", int(sys.argv[1])), handler).serve_forever()
' "$PORT" >/dev/null 2>&1 &
SERVER=$!
PROFILE="$(mktemp -d)"
trap 'kill $SERVER 2>/dev/null; rm -rf "$PROFILE"' EXIT
for _ in $(seq 50); do
  curl -s -o /dev/null "http://127.0.0.1:$PORT/tests/print/engine.test.html" && break
  sleep 0.1
done
results() {
  python3 -c '
import sys, re, html
m = re.search(r"<pre id=\"results\">(.*?)</pre>", sys.stdin.read(), re.S)
print(html.unescape(m.group(1)) if m else "NO RESULTS")
'
}

# Unit tests: virtual time lets every async test finish before the DOM is dumped.
OUT="$(chromium --headless=new --disable-gpu --no-sandbox --user-data-dir="$PROFILE" --disable-extensions --virtual-time-budget=20000 \
  --dump-dom "http://127.0.0.1:$PORT/tests/print/engine.test.html" 2>/dev/null | results)"
printf '%s\n' "$OUT"

# Performance: real time (virtual time would freeze the clock), so wait with --timeout.
PERF="$(chromium --headless=new --disable-gpu --no-sandbox --user-data-dir="$PROFILE" --disable-extensions --timeout=30000 \
  --dump-dom "http://127.0.0.1:$PORT/tests/print/engine.perf.html" 2>/dev/null | results)"
printf '%s\n' "$PERF"

grep -q '^DONE 0 failed$' <<<"$OUT" && grep -q '^DONE 0 failed$' <<<"$PERF"
