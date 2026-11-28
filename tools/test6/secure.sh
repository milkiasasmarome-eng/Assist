#!/bin/bash
# Sichert fertige test6-Blöcke (ohne Ergebnisse anzuzeigen): Prüfsummen in MANIFEST.json, Commit und Push.
# Aufruf: tools/test6/secure.sh   (nur im Zweig entwicklung/0.4.0)
set -e
cd "$(dirname "$0")/../.."
[ "$(git rev-parse --abbrev-ref HEAD)" = entwicklung/0.4.0 ] || { echo "falscher Zweig"; exit 1; }
node -e '
const fs=require("fs"),c=require("crypto"),p="tools/test6/MANIFEST.json",d="tests/results/v05/test6/blocks";
const m=JSON.parse(fs.readFileSync(p,"utf8"));
for(const f of fs.readdirSync(d).filter(f=>f.endsWith(".json")&&!f.includes(".tmp")).sort()) m.blocksSecured[f]=c.createHash("sha256").update(fs.readFileSync(d+"/"+f)).digest("hex");
fs.writeFileSync(p,JSON.stringify(m,null,1)+"\n");
console.log(Object.keys(m.blocksSecured).length+" Blockdateien gesichert");'
git add tools/test6/MANIFEST.json tests/results/v05/test6/blocks tests/results/v05/test6/logs/queue.log
git diff --cached --quiet && { echo "nichts Neues"; exit 0; }
git commit -q -m "test6: fertige Blöcke sichern (blind, Prüfsummen)

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
Claude-Session: https://claude.ai/code/session_01R8J2fEF3bkRWFxWV7a6WKj"
for i in 1 2 3 4; do git push -q -u origin entwicklung/0.4.0 && break; sleep $((2**i)); done
