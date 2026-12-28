#!/usr/bin/env bash
# Uruchamia Gradle, a przy błędzie pokazuje samą przyczynę. Użycie: buduj.sh <zadania…>
cd "$(dirname "$0")"; set -o pipefail
gradle --console=plain "$@" 2>&1 | tee /tmp/g.txt && exit 0
{ grep -E "(error|Error): " -A2 /tmp/g.txt | head -30; sed -n '/What went wrong/,/Try:/p' /tmp/g.txt | head -40; } | tr '\n' ' ' | sed 's/^/::error title=Budowanie::/'
exit 1
