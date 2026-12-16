#!/bin/sh
# Runs the full selection-safety study repo by repo (one suite at a time) and commits each repo's results when it finishes.
# usage: sh bench/selection-safety-chain.sh name:n [name:n ...]
cd "$(dirname "$0")/.." || exit 1
for pair in "$@"; do
  name=${pair%%:*}; n=${pair#*:}
  node bench/selection-safety-full.mjs --name "$name" --n "$n" || { echo "chain: $name failed"; exit 1; }
  git add "studies/selection-safety/$name" && git commit -q -m "Selection safety full run: $name, $n mutants" && echo "chain: committed $name"
done
echo "chain: all done"
