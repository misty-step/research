#!/bin/bash
# usage: checks.sh TASK WORKDIR  -> runs hidden tests + regression checks; exit 0 only if all pass
export PATH=/usr/local/bin:/usr/local/cargo/bin:/usr/local/go/bin:/bench/node/bin:/usr/bin:/bin
export GOMODCACHE=/bench/toolhome/gomod GOCACHE=${GOCACHE:-/bench/toolhome/gocache} GOFLAGS=-modcacherw GOPROXY=off RUSTUP_HOME=/usr/local/rustup CARGO_HOME=/bench/toolhome/cargo CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=2 CARGO_INCREMENTAL=1
t=$1; cd "$2" || exit 9; H=/bench/hidden/$t
rc=0; step(){ local n=$1; shift; echo "=== $n"; "$@" 2>&1 | tail -${TAILN:-60}; local r=${PIPESTATUS[0]}; echo "=== $n exit $r"; [ $r = 0 ] || rc=1; }
[ "$NOHIDDEN" ] || cp -r $H/. .
case $t in
 go-proviso) step hidden go test ./internal/compare; step regression go test ./internal/api ./internal/record ./internal/decide; step gate bash -c 'go run ./cmd/corpus -out /tmp/c$$ >/dev/null && go run ./cmd/eval -corpus /tmp/c$$; r=$?; rm -rf /tmp/c$$; exit $r';;
 go-scry) step hidden go test ./internal/exact; step regression go vet ./internal/exact ./internal/web ./internal/app;;
 ts-maelstrom) step hidden node --import tsx --test tests/neon-rules.test.ts; step regression node --import tsx --test tests/bell*.test.ts tests/*rules*.test.ts; step typecheck npx --no-install tsc --noEmit;;
 ts-cloudpost) step hidden bun test tests/worker.test.ts; step regression bun test; step typecheck npx --no-install tsc --noEmit;;
 rs-landmark) grep -q 'mod synthesis_tests;' crates/landmark/src/main.rs || sed -i '0,/^mod synthesis;/s//mod synthesis;\n#[cfg(test)]\nmod synthesis_tests;/' crates/landmark/src/main.rs
   step hidden cargo test -p landmark --offline; step replay cargo run -q -p landmark --offline -- replay-action --scenario synthesis_cost_policy;;
 rs-inventory) step hidden cargo test -p inventory-core --lib --tests --offline; step callers cargo check -p inventory-web -p inventory-worker --offline;;
esac
exit $rc
