#!/usr/bin/env bash
set -euo pipefail
repo="yedidesigner/k-move"
project_status="https://vercel.com/yedi3/k-move/"
base="$(git rev-parse HEAD)"
paths=(src/data/maps/g.svg src/data/maps/e.svg src/data/maps/lifecycle.json)
remote_main() { gh api "repos/$repo/git/ref/heads/main" --jq '.object.sha'; }
summary() { printf '%s\n' "$*" >> "$GITHUB_STEP_SUMMARY"; printf '%s\n' "$*"; }
assert_main() {
  if [[ "$(remote_main)" != "$base" ]]; then
    echo "::error::Main advanced; no publication. Retry against the latest main."
    exit 1
  fi
}
map_digest() {
  for f in "${paths[@]}"; do git show "$1:$f" || return 1; done | sha256sum | cut -d' ' -f1
}
live_digest() {
  curl --silent --fail --max-time 12 -H 'Cache-Control: no-cache' \
    "https://k-move.vercel.app/k-move-atlas-revision.json?verify=$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT" |
    jq -er '.digest | select(type == "string" and test("^[a-f0-9]{64}$"))' 2>/dev/null || true
}
pending_prs() {
  gh api --paginate "repos/$repo/pulls?state=open&base=main&per_page=100" --jq \
    '.[] | select(.head.ref|startswith("sync/figma-atlas-")) | .number'
}
check_paths() {
  local f count=0 has_meta=0
  while IFS= read -r f; do
    [[ -n "$f" ]] || continue
    count=$((count+1))
    case "$f" in
      src/data/maps/g.svg|src/data/maps/e.svg) ;;
      src/data/maps/lifecycle.json) has_meta=1 ;;
      *) echo "::error::Unexpected path: $f"; return 1 ;;
    esac
  done
  [[ "$count" -ge 1 && "$has_meta" == 1 ]]
}
resume_pr() {
  local pr="$1" info head parent state statuses expected changed
  info="$(gh api "repos/$repo/pulls/$pr")"
  if ! jq -e --arg repo "$repo" '.state=="open" and .base.ref=="main" and .head.repo.full_name==$repo and .user.login=="github-actions[bot]" and (.head.ref|test("^sync/figma-atlas-[0-9]+-[0-9]+$"))' <<< "$info" >/dev/null; then
    echo "::error::Pending PR identity is not an approved bot snapshot."
    exit 1
  fi
  head="$(jq -er '.head.sha' <<< "$info")"
  [[ "$head" =~ ^[a-f0-9]{40}$ ]]
  parent="$(gh api "repos/$repo/git/commits/$head" --jq 'if (.parents|length)==1 then .parents[0].sha else empty end')"
  [[ "$parent" =~ ^[a-f0-9]{40}$ ]]
  git fetch --quiet --no-tags --depth=1 origin "$head" "$parent"
  changed="$(git diff --name-only "$parent" "$head")"
  check_paths <<< "$changed" || { echo "::error::Pending PR changes unexpected files."; exit 1; }
  # Workflow-only edits made while a map preview was queued do not alter its app inputs.
  while IFS= read -r f; do
    [[ -n "$f" ]] || continue
    case "$f" in
      .github/workflows/figma-atlas-sync.yml|scripts/publish_figma_maps.sh|docs/figma-map-sync.md) ;;
      *) echo "::error::Main application changed since the snapshot. Review PR #$pr against the new base; no automatic merge."; exit 1 ;;
    esac
  done < <(git diff --name-only "$parent" "$base")
  # Confirm the PR's current diff, not only its source commit.
  changed="$(gh api --paginate "repos/$repo/pulls/$pr/files?per_page=100" --jq '.[].filename')"
  check_paths <<< "$changed" || { echo "::error::Pending PR scope changed."; exit 1; }
  statuses="$(gh api "repos/$repo/commits/$head/status")"
  state="$(jq -r --arg prefix "$project_status" '[.statuses[] | select((.context|startswith("Vercel")) and ((.target_url//"")|startswith($prefix)))][0].state // "pending"' <<< "$statuses")"
  case "$state" in
    pending) summary "Deferred: PR #$pr saved, Vercel preview not ready. Next scheduled run resumes this PR. Not published."; return 0 ;;
    failure|error) echo "::error::Vercel preview failed for PR #$pr. No publication."; exit 1 ;;
    success) ;;
    *) echo "::error::Unexpected preview status."; exit 1 ;;
  esac
  if [[ "$(jq -r '.state' <<< "$statuses")" != success ]]; then
    summary "Deferred: PR #$pr awaits remaining checks. Not published."
    return 0
  fi
  if [[ "$(jq -r '.mergeable' <<< "$info")" != true ]]; then
    summary "Deferred: PR #$pr is not confirmed mergeable. Not published."
    return 0
  fi
  assert_main
  expected="$(map_digest "$head")"
  [[ "$expected" =~ ^[a-f0-9]{64}$ ]]
  gh pr merge "$pr" --repo "$repo" --squash --match-head-commit "$head"
  if [[ "$(live_digest)" == "$expected" ]]; then
    summary "Verified production atlas: https://k-move.vercel.app/materials?guide=service-development-lifecycle"
  else
    summary "PR #$pr merged after verified preview; production deployment still pending. Next scheduled run checks the exact published digest. Not yet verified live."
  fi
}
assert_main
mode="${1:-publish}"
case "$mode" in
  resume)
    prs="$(pending_prs)"
    if [[ -n "$prs" ]]; then
      echo "skip_export=true" >> "$GITHUB_OUTPUT"
      mapfile -t pending <<< "$prs"
      if [[ "${#pending[@]}" -ne 1 ]]; then
        echo "::error::Multiple atlas PRs need review; no new export."
        exit 1
      fi
      [[ "${pending[0]}" =~ ^[0-9]+$ ]]
      resume_pr "${pending[0]}"
      exit 0
    fi
    # Do not create another snapshot until the current main map digest is live.
    expected="$(map_digest "$base")"
    if [[ "$(live_digest)" != "$expected" ]]; then
      echo "skip_export=true" >> "$GITHUB_OUTPUT"
      summary "Deferred: current main atlas digest is not verified on production. No new export or PR."
      exit 0
    fi
    echo "skip_export=false" >> "$GITHUB_OUTPUT"
    ;;
  publish)
    if [[ -n "$(pending_prs)" ]]; then
      echo "::error::An atlas PR appeared during export. Next run resumes it."
      exit 1
    fi
    git add -- "${paths[@]}"
    changed="$(git diff --cached --name-only)"
    if [[ -z "$changed" ]]; then exit 0; fi
    check_paths <<< "$changed" || { echo "::error::Invalid snapshot scope."; exit 1; }
    branch="sync/figma-atlas-$GITHUB_RUN_ID-$GITHUB_RUN_ATTEMPT"
    git config user.name "github-actions[bot]"
    git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
    gh auth setup-git
    git switch -c "$branch"
    git commit -m "Sync approved Figma lifecycle maps"
    assert_main
    git push origin "HEAD:refs/heads/$branch"
    pr_url="$(gh pr create --repo "$repo" --base main --head "$branch" --title "Sync Figma lifecycle maps" --body "Automated read-only export of the two approved frames. SVG and navigation metadata updated together. Merge only after the K-MOVE Vercel preview succeeds.")"
    summary "Snapshot staged: $pr_url. Preview pending; next scheduled run resumes this PR. Not yet published."
    ;;
  *) exit 2 ;;
esac
