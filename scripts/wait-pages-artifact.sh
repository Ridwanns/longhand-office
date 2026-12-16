#!/usr/bin/env bash
set -eu
# Upload completion can precede visibility in the Actions API used by deploy-pages.
for delay in 2 4 8 16 30 30; do
  sleep "$delay"
  if ready=$(gh api "repos/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}/artifacts" \
      --jq 'any(.artifacts[]; .name == "github-pages" and .expired == false and .size_in_bytes > 0)') && [[ "$ready" == true ]]; then
    exit 0
  fi
done
echo "::error::Pages artifact unavailable after 90 seconds"
exit 1
