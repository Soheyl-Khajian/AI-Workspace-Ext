#!/usr/bin/env bash
# Opens Google Chrome with a separate test profile, for live checks on
# ChatGPT, Claude and Gemini (roadmap B0).
#
# - The profile lives OUTSIDE the repo (default ~/.aiw-test-profile), apart
#   from your everyday Chrome profile. Logins you make here stay there.
# - This script holds no accounts or passwords. Nothing from the profile is
#   ever copied into the repo (roadmap D7).
# - First run: log into the three sites in the window that opens, then close it.
#   The command returns when the window is closed.
#
# Override the location with AIW_TEST_PROFILE=/some/dir, or the browser with
# CHROME=/path/to/chrome.
set -euo pipefail

PROFILE="${AIW_TEST_PROFILE:-$HOME/.aiw-test-profile}"
CHROME="${CHROME:-$(command -v google-chrome-stable || command -v google-chrome || true)}"

if [ -z "$CHROME" ]; then
  echo "Google Chrome not found. Set CHROME=/path/to/chrome." >&2
  exit 1
fi

mkdir -p "$PROFILE"
echo "Test profile: $PROFILE"
echo "Log into ChatGPT, Claude and Gemini, then close the window."

exec "$CHROME" \
  --user-data-dir="$PROFILE" \
  --no-first-run \
  --no-default-browser-check \
  https://chatgpt.com/ https://claude.ai/ https://gemini.google.com/
