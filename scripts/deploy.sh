#!/bin/sh
# Tests, builds and publishes dist/ to the gh-pages branch, which GitHub Pages serves.
set -e
cd "$(dirname "$0")/.."
export GH_CONFIG_DIR="${GH_CONFIG_DIR:-$HOME/.gh}" # ~/.config is not writable on this Mac
npm test
npm run build
touch dist/.nojekyll
name=$(git config user.name) email=$(git config user.email) rev=$(git rev-parse --short HEAD)
cd dist
rm -rf .git && git init -qb gh-pages && git add -A
git -c user.name="$name" -c user.email="$email" commit -qm "Deploy $rev"
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -qf https://github.com/tarun-57/vocab-mountain.git gh-pages
rm -rf .git
echo "Published https://tarun-57.github.io/vocab-mountain/"
