#!/usr/bin/env bash
# Replaces the public "Latest Build" release with the installers in a directory.
#
# The new release is uploaded as a draft first, so the old one stays available
# until its replacement is complete, and comes back if the swap fails.
#
# Usage: publish-latest.sh <directory>
# Needs GH_TOKEN and GITHUB_REPOSITORY, and a full checkout of the built commit.
set -euo pipefail

builds="$1"
releases="repos/$GITHUB_REPOSITORY/releases"
commit="$(git rev-parse HEAD)"
draft=""
hidden=""

cleanup() {
  status=$?
  if [ "$status" -eq 0 ]; then
    return
  fi

  # Publishing can succeed even if its reply never arrives, so look first
  state=none
  if [ -n "$draft" ]; then
    state="$(gh api "$releases/$draft" --jq .draft || echo unknown)"
  fi
  if [ "$state" = false ]; then
    echo "::error::The new Latest Build is public, but the job failed after that"
    return
  fi

  if [ -n "$hidden" ]; then
    echo "Putting the previous release back"
    gh api -X PATCH "$releases/$hidden" -F draft=false -F prerelease=true \
      -f make_latest=false --silent ||
      echo "::error::Could not put release $hidden back: publish it by hand"
  fi
  if [ "$state" = true ]; then
    gh api -X DELETE "$releases/$draft" --silent || true
  fi
  echo "::error::The new Latest Build was not published"
}
trap cleanup EXIT
# Cancelling the job counts as a failure, or cleanup would see a success
trap 'exit 130' INT
trap 'exit 143' TERM

# A build that waited a long time for a runner can finish after a newer one.
# Compare with the published build, not with main: commits that only touch the
# docs aren't built, so the newest commit may never get a release.
newer_is_published() {
  git fetch --quiet --force origin refs/tags/latest:refs/tags/latest || return 1
  published="$(git rev-parse 'refs/tags/latest^{commit}')"
  [ "$published" != "$commit" ] &&
    git merge-base --is-ancestor "$commit" "$published"
}

skip_if_outdated() {
  if newer_is_published; then
    echo "::notice::A newer build is already published, leaving it in place"
    if [ -n "$draft" ]; then
      gh api -X DELETE "$releases/$draft" --silent
    fi
    exit 0
  fi
}

skip_if_outdated

files=()
for type in snap dmg msi AppImage; do
  found=0
  for file in "$builds"/*."$type"; do
    [ -f "$file" ] || continue
    files+=("$file")
    found=1
  done
  if [ "$found" -eq 0 ]; then
    echo "::error::No .$type file in $builds"
    exit 1
  fi
done

# Drafts don't create a tag, so this name is never public
draft="$(gh api -X POST "$releases" -f tag_name=latest-next \
  -f name="Latest Build" -F draft=true -F prerelease=true --jq .id)"

for file in "${files[@]}"; do
  echo "Uploading $(basename "$file")"
  gh api -X POST -H "Content-Type: application/octet-stream" --input "$file" \
    --silent \
    "https://uploads.github.com/$releases/$draft/assets?name=$(basename "$file")"
done

# The uploads take a while, so look again
skip_if_outdated

# Move the tag without deleting it: a release whose tag goes away becomes a
# draft. GitHub refuses this if the workflows changed on main since this
# commit, so do it while the old release is still untouched.
git -c user.name="GitHub Actions" -c user.email="actions@github.com" \
  tag --force -a latest -m "Latest build" "$commit"
git push --force origin refs/tags/latest

# Two published releases can't share a tag, so hide the old one for a moment
old="$(gh api --paginate "$releases" \
  --jq '.[] | select(.tag_name == "latest" and (.draft | not)) | .id')"
if [ -n "$old" ]; then
  hidden="$old"
  gh api -X PATCH "$releases/$old" -F draft=true --silent
fi

gh api -X PATCH "$releases/$draft" -f tag_name=latest -F draft=false \
  -F prerelease=true -f make_latest=false --silent
echo "Published Latest Build from $commit"
hidden=""
draft=""

if [ -n "$old" ]; then
  gh api -X DELETE "$releases/$old" --silent ||
    echo "::warning::Could not delete the previous release, now draft $old"
fi
