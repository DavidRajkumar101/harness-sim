# Demo assets

Place the recorded demo GIF here as `demo.gif` — it is referenced from the
README's Demo section.

Suggested recording (20–30s terminal session):

```sh
asciinema rec demo.cast --command "bash demo.sh"
agg demo.cast demo.gif
```

where `demo.sh` runs:

```sh
npx -y -p harness-sim sim bootstrap --project /tmp/demo
npx -y -p harness-sim sim record --root-cause "..." --modification "..." --model kimi --project /tmp/demo
# ... then trigger a model switch in OpenCode and show the ledger row + advisory
```
