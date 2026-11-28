#!/usr/bin/env bash
set -euo pipefail
repo="yedidesigner/k-move"
project_status="https://vercel.com/yedi3/k-move/"
base="$(git rev-parse HEAD)"
remote_main() { gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha'; }
if [[ "$(remote_main)" != "$base" ]]; then
  echo "::error::Main changed during export; no publish."
  exit 1
fi
existing="$(gh pr list --repo "$repo" --state open --base main --json headRefName --jq '.[] | select(.headRefName|startswith("sync/figma-atlas-")) | .headRefName')"
if [[ -n "$existing" ]]; then
  echo "::error::An earlier atlas PR is open. Inspect it before retrying."
  exit 1
fi
git add -- src/data/maps/g.svg src/data/maps/e.svg src/data/maps/lifecycle.json
mapfile -t changed < <(git diff --cached --name-only)
if [[ "${#changed[@]}" -eq 0 ]]; then exit 0; fi
# Stage all three files as one snapshot, but an unchanged SVG need not have a diff.
if ! git diff --cached --name-only | grep -Fxq "src/data/maps/lifecycle.json"; then
  echo "::error::Missing updated navigation metadata for the atlas snapshot."
  exit 1
fi
for f in "${changed[@]}"; do
  case "$f" in src/data/maps/g.svg|src/data/maps/e.svg|src/data/maps/lifecycle.json) ;; *) exit 1 ;; esac
done
branch="sync/figma-atlas-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
gh auth setup-git
git switch -c "$branch"
git commit -m "Sync approved Figma lifecycle maps"
head="$(git rev-parse HEAD)"
expected="$(cat src/data/maps/g.svg src/data/maps/e.svg src/data/maps/lifecycle.json | sha256sum | cut -d' ' -f1)"
git push origin "HEAD:refs/heads/$branch"
pr="$(gh pr create --repo "$repo" --base main --head "$branch" --title "Sync Figma lifecycle maps" --body "Automated read-only export of the two approved frames. SVG and navigation metadata updated together. Merge only after the K-MOVE Vercel preview succeeds.")"
echo "Preview pull request: $pr" >> "$GITHUB_STEP_SUMMARY"
preview_ready=0
for attempt in $(seq 1 40); do
  statuses="$(gh api "repos/$repo/commits/$head/status")"
  state="$(jq -r --arg prefix "$project_status" '[.statuses[]|select((.context|startswith("Vercel")) and ((.target_url//"")|startswith($prefix)))][0].state // "pending"' <<< "$statuses")"
  if [[ "$state" == success ]]; then
    if [[ "$(jq -r '.state' <<< "$statuses")" == success ]]; then preview_ready=1; break; fi
  elif [[ "$state" == failure || "$state" == error ]]; then
    echo "::error::Vercel preview failed. PR left open; main unchanged."
    exit 1
  fi
  sleep 15
done
if [[ "$preview_ready" != 1 ]]; then
  echo "::error::Could not confirm the intended Vercel preview. PR left open."
  exit 1
fi
if [[ "$(remote_main)" != "$base" ]]; then echo "::error::Main advanced; review the preview again."; exit 1; fi
if [[ "$(gh pr view "$pr" --repo "$repo" --json mergeable --jq .mergeable)" != MERGEABLE ]]; then
  echo "::error::Pull request is not confirmed mergeable."
  exit 1
fi
gh pr merge "$pr" --repo "$repo" --squash --match-head-commit "$head"
echo "Merged after preview; checking the actual production alias." >> "$GITHUB_STEP_SUMMARY"
# Check an immutable digest built from the three exact files, not merely HTTP 200.
for attempt in $(seq 1 40); do
  received="$(curl --silent --show-error --fail --max-time 12 -H 'Cache-Control: no-cache' "https://k-move.vercel.app/k-move-atlas-revision.json?verify=$GITHUB_RUN_ID-$attempt" | jq -r .digest 2>/dev/null || true)"
  if [[ "$received" == "$expected" ]]; then
    echo "Verified production map revision: https://k-move.vercel.app/materials?guide=service-development-lifecycle" >> "$GITHUB_STEP_SUMMARY"
    exit 0
  fi
  sleep 15
done
echo "::error::Merged, but the exact production atlas digest was not confirmed. Inspect Vercel; do not report success."
exit 1
