#!/usr/bin/env bash
# Install a reviewed copy outside the checkout; do not execute fetched scripts automatically.
set -Eeuo pipefail
umask 077
ROOT=/srv/keyaki-kitchen-homepage
STATE=/var/lib/keyaki-homepage-deploy
BACKUPS=/srv/keyaki-kitchen-backups
REPO=konnai36/keyaki-kitchen-homepage
PREVIEW=keyaki-homepage-preview
PORT=18095
PROD=keyakigaoka-shokudo
PROD_IMAGE=keyaki-kitchen-homepage:production
mkdir -p "$STATE" "$BACKUPS"
exec 9>"$STATE/lock"
flock -n 9 || exit 0
say(){ printf '%s %s\n' "$(date -Is)" "$*"; }
die(){ say "STOP: $*"; exit 1; }
g(){ git -c safe.directory="$ROOT" -C "$ROOT" "$@"; }
[[ -d "$ROOT/.git" && -f "$ROOT/.env.production" ]] || die 'Missing checkout or production environment file'
[[ "$(g remote get-url origin)" =~ ^(https://github.com/konnai36/keyaki-kitchen-homepage(\.git)?|git@github.com:konnai36/keyaki-kitchen-homepage\.git)$ ]] || die 'Unexpected Git remote'
[[ -z "$(g status --porcelain --untracked-files=no)" ]] || die 'Tracked local changes; review manually'
gh auth status --hostname github.com >/dev/null 2>&1 || die 'GitHub CLI authentication required for service account'
g -c credential.helper= -c 'credential.helper=!gh auth git-credential' fetch --no-tags "https://github.com/$REPO.git" +refs/heads/main:refs/remotes/origin/main +refs/heads/preview:refs/remotes/origin/preview
preview_sha=$(g rev-parse refs/remotes/origin/preview)
main_sha=$(g rev-parse refs/remotes/origin/main)
tree(){ g rev-parse "$1^{tree}"; }
ci_ok(){
  local sha=$1 branch=$2
  gh api --method GET "repos/$REPO/actions/workflows/site-ci.yml/runs" -f branch="$branch" -f event=push -f head_sha="$sha" -f per_page=20 --jq '.workflow_runs | sort_by(.run_number,.run_attempt) | last | select(.status=="completed" and .conclusion=="success") | .head_sha' 2>/dev/null | grep -Fxq "$sha"
}
read_state(){ [[ -f "$STATE/$1" ]] && cat "$STATE/$1" || true; }
write_state(){ printf '%s\n' "$2" > "$STATE/$1.tmp"; mv "$STATE/$1.tmp" "$STATE/$1"; }
exists(){ docker container inspect "$1" >/dev/null 2>&1; }
managed(){ [[ "$(docker inspect -f '{{index .Config.Labels "org.okayu.site-deploy"}}' "$1")" == preview ]]; }
if [[ ! -s "$STATE/preview-password" ]]; then openssl rand -hex 24 > "$STATE/preview-password"; fi
preview_password=$(cat "$STATE/preview-password")
health(){
  local p=$1 mode=$2 body
  for ((i=0;i<30;i++)); do
    if body=$(curl -fsS --max-time 3 "http://127.0.0.1:$p/") && [[ "$body" == *けやきが丘地域食堂* ]] && curl -fsS --max-time 3 "http://127.0.0.1:$p/data/site.json" >/dev/null && curl -fsS --max-time 3 "http://127.0.0.1:$p/assets/kitchen_archive_001_thumb.jpg" >/dev/null; then
      if [[ "$mode" == preview && "$body" == *プレビュー・確認用* ]] || [[ "$mode" == production && "$body" != *プレビュー・確認用* ]]; then return 0; fi
    fi
    sleep 2
  done
  return 1
}
run_preview(){
  local name=$1 bind=$2 img=$3
  local -a restart=()
  if [[ "$name" == "$PREVIEW" ]]; then restart=(--restart unless-stopped); fi
  STAFF_PASSWORD="$preview_password" docker run -d --name "$name" "${restart[@]}" --label org.okayu.site-deploy=preview --read-only --tmpfs /app/data --security-opt no-new-privileges --cap-drop ALL --cap-add NET_BIND_SERVICE -e STAFF_PASSWORD -e PREVIEW_MODE=1 -p "$bind:80" "$img" >/dev/null
}
# Only the preview branch is built; the exact verified image is later promoted.
if [[ "$(read_state preview-sha)" != "$preview_sha" || "$(read_state preview-image)" == "" ]] || ! exists "$PREVIEW" || [[ "$(docker inspect -f '{{.State.Running}}' "$PREVIEW")" != true ]]; then
  if [[ "$(read_state preview-failed)" == "$preview_sha" ]]; then say "Previous preview failure; waiting for manual retry or new commit"; exit 0; fi
  if ci_ok "$preview_sha" preview; then
    say "Building preview $preview_sha"
    img="keyaki-kitchen-homepage:preview-$preview_sha"
    stage=$(mktemp -d "$STATE/build.XXXXXX")
    candidate="keyaki-homepage-candidate-$$"
    cleanup(){ if exists "$candidate" && managed "$candidate"; then docker rm -f "$candidate" >/dev/null || true; fi; rm -rf "$stage"; }
    trap cleanup EXIT
    # Export tracked files only, never the existing .env.production or analytics.
    g archive "$preview_sha" | tar -xf - -C "$stage"
    if ! docker build -t "$img" "$stage"; then write_state preview-failed "$preview_sha"; die 'Preview image build failed'; fi
    if ! run_preview "$candidate" '127.0.0.1:' "$img"; then write_state preview-failed "$preview_sha"; die 'Candidate startup failed'; fi
    candidate_port=$(docker port "$candidate" 80/tcp | sed -n 's/^127\.0\.0\.1://p')
    [[ "$candidate_port" =~ ^[0-9]+$ ]] || die 'Candidate port unavailable'
    if ! health "$candidate_port" preview; then write_state preview-failed "$preview_sha"; die 'Candidate unhealthy; existing preview retained'; fi
    if exists "$PREVIEW" && ! managed "$PREVIEW"; then die 'Preview container name already used by another service'; fi
    old_preview=""
    if exists "$PREVIEW"; then old_preview=$(docker inspect -f '{{.Image}}' "$PREVIEW"); docker rm -f "$PREVIEW" >/dev/null; fi
    if run_preview "$PREVIEW" "127.0.0.1:$PORT" "$img" && health "$PORT" preview; then
      write_state preview-image "$(docker inspect -f '{{.Image}}' "$PREVIEW")"
      write_state preview-sha "$preview_sha"
      rm -f "$STATE/preview-failed"
      say "PREVIEW READY $preview_sha at 127.0.0.1:$PORT"
    else
      write_state preview-failed "$preview_sha"
      if exists "$PREVIEW" && managed "$PREVIEW"; then docker rm -f "$PREVIEW" >/dev/null; fi
      if [[ -n "$old_preview" ]]; then run_preview "$PREVIEW" "127.0.0.1:$PORT" "$old_preview" || true; fi
      die 'Preview replacement failed; previous preview restoration attempted'
    fi
    cleanup
    trap - EXIT
  else say 'Preview CI not yet successful; retaining current preview'; fi
fi
# Production requires a merged PR from the exact deployed preview commit,
# successful main CI and an identical full Git tree. No direct main push deploys.
approved_preview=$(read_state preview-sha)
[[ -n "$approved_preview" ]] || exit 0
[[ "$(read_state production-sha)" != "$main_sha" && "$(read_state production-failed)" != "$main_sha" ]] || exit 0
[[ "$(tree "$main_sha")" == "$(tree "$approved_preview")" ]] || { say 'Main differs from deployed preview; production unchanged'; exit 0; }
if ! gh api "repos/$REPO/commits/$main_sha/pulls" --jq '.[] | select(.merged_at != null and .base.ref=="main" and .head.ref=="preview" and .head.repo.full_name=="konnai36/keyaki-kitchen-homepage") | [.merge_commit_sha,.head.sha] | @tsv' 2>/dev/null | grep -Fxq "$(printf '%s\t%s' "$main_sha" "$approved_preview")"; then say 'No matching merged preview PR; production unchanged'; exit 0; fi
ci_ok "$main_sha" main || { say 'Main CI not yet successful; production unchanged'; exit 0; }
exists "$PREVIEW" && managed "$PREVIEW" || die 'Verified preview container missing'
img=$(read_state preview-image)
[[ -n "$img" && "$(docker inspect -f '{{.Image}}' "$PREVIEW")" == "$img" ]] || die 'Preview image mismatch'
health "$PORT" preview || die 'Preview no longer healthy'
exists "$PROD" || die 'Existing production container missing'
[[ "$(docker inspect -f '{{.State.Running}}' "$PROD")" == true ]] || die 'Production container is not running'
project=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project"}}' "$PROD")
workdir=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.working_dir"}}' "$PROD")
compose=$(docker inspect -f '{{index .Config.Labels "com.docker.compose.project.config_files"}}' "$PROD")
[[ -n "$project" && "$workdir" == "$ROOT" ]] || die 'Production Compose project mismatch'
[[ "$compose" == "$ROOT/docker-compose.yml.production" || "$compose" == "$ROOT/docker-compose.yml" ]] || die 'Unexpected production Compose config'
[[ "$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/app/data"}}{{.Source}}{{end}}{{end}}' "$PROD")" == "$ROOT/analytics-data" ]] || die 'Unexpected production analytics mount'
# Do not auto-apply infrastructure changes. The current checked-out Compose must
# match the approved revision; changing it requires separate operator review.
relative=$(basename "$compose")
[[ "$(g show "$main_sha:$relative")" == "$(cat "$compose")" ]] || die 'Compose change requires manual review'
dc(){ docker compose -f "$compose" -p "$project" "$@"; }
[[ "$(dc config --images)" == "$PROD_IMAGE" ]] || die 'Unexpected production image tag'
[[ "$(docker inspect -f '{{.Config.Image}}' "$PROD")" == "$PROD_IMAGE" ]] || die 'Unexpected running production image'
backup="$BACKUPS/cicd-$(date +%Y%m%d-%H%M%S)-$main_sha"
mkdir -p "$backup"
cp -a "$ROOT/analytics-data" "$backup/"
old=$(docker inspect -f '{{.Image}}' "$PROD")
rollback="keyaki-kitchen-homepage:rollback-$(date +%Y%m%d-%H%M%S)"
docker tag "$old" "$rollback"
docker tag "$img" "$PROD_IMAGE"
say "Promoting preview image $img to production for $main_sha"
if dc up -d --no-build --no-deps --force-recreate "$PROD" && health 8094 production && [[ "$(docker inspect -f '{{.Image}}' "$PROD")" == "$img" ]]; then
  write_state production-sha "$main_sha"
  rm -f "$STATE/production-failed"
  say "PRODUCTION READY $main_sha"
else
  write_state production-failed "$main_sha"
  say "Production unhealthy; restoring $rollback"
  docker tag "$rollback" "$PROD_IMAGE"
  if dc up -d --no-build --no-deps --force-recreate "$PROD" && health 8094 production; then say 'Rollback healthy'; else say 'Rollback failed; operator intervention required'; fi
  exit 1
fi
