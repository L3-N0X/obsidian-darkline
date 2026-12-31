#!/usr/bin/env bash
# Keeps darkline/ and rune/ at what patches/ and versions.sh say. `scripts/clones.sh` updates clones that are behind,
# as after a pull. It never touches changes that are nowhere else: then it stops. Other scripts source it.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
. scripts/versions.sh

revision() { # folder
  if [ "$1" = darkline ]; then echo "refs/tags/$DARKLINE_TAG"; else echo "$RUNE_REV"; fi
}
git_dir() { git -C "$1" rev-parse --absolute-git-dir; }

# The files of a clone as a tree. In an index of its own: new files belong in it, and the clone's stays as it is.
# That index is left behind for `update`. Joined with &&, as `set -e` has no effect inside $(…): half a snapshot
# would look like a clone without changes.
snapshot() { # folder
  local dir
  dir=$(git_dir "$1") &&
    cp -f "$dir/index" "$dir/patches-index" &&
    GIT_INDEX_FILE=$dir/patches-index git -C "$1" add -A &&
    GIT_INDEX_FILE=$dir/patches-index git -C "$1" write-tree
}

# What was changed since a revision, as patches/ keeps it.
changes() { # folder, revision, tree
  local out=()
  [ "$1" != darkline ] || out=(':!.cargo/config.toml' ':!Cargo.lock')
  # Spelled out, so that nobody's git settings change how the same patch is written.
  GIT_CONFIG_GLOBAL=/dev/null git -C "$1" diff --binary --no-color --no-ext-diff --no-renames \
    --diff-algorithm=histogram --unified=3 "$2" "$3" -- . ${out[@]+"${out[@]}"}
}

# Compares two patches. Git writes a file's hash as short as it can, which differs from clone to clone.
same_patch() { # file, file
  local short='s/^index ([0-9a-f]{7})[0-9a-f]*\.\.([0-9a-f]{7})[0-9a-f]*/index \1..\2/'
  cmp -s <(sed -E "$short" "$1") <(sed -E "$short" "$2")
}

# Names a patch together with the revision it is for.
name_of() { { echo "$1"; cat; } | git hash-object --stdin; } # revision, patch on stdin
wanted() { name_of "$(revision "$1")" < "patches/$1.patch"; } # folder

# Notes that a clone holds patches/ as they are now. Later changes are then known to be made on top of them.
note_base() { wanted "$1" > "$(git_dir "$1")/patches-base"; } # folder

# Compares a clone with patches/ and sets `state`:
#   same      nothing to do
#   edited    changes on top of the current patches
#   behind    an older version of the patches, or none, and no changes of its own
#   diverged  changes, but not on top of the current patches
# and `tree`, and for `behind` whether it is of the same revision (`moved`).
compare() { # folder
  local folder=$1 rev base commit old_rev
  rev=$(revision "$folder") moved=
  tree=$(snapshot "$folder")
  if git -C "$folder" cat-file -e "$rev^{commit}" 2>/dev/null &&
    same_patch <(changes "$folder" "$rev" "$tree") "patches/$folder.patch"; then
    state=same
    return
  fi
  base=$(cat "$(git_dir "$folder")/patches-base" 2>/dev/null || true)
  if [ "$base" = "$(wanted "$folder")" ]; then
    state=edited
    return
  fi
  state=behind
  # Any version this repository has had, on any branch: nothing is lost when it is replaced.
  for commit in $(git log --all --full-history --format=%H -- "patches/$folder.patch" scripts/versions.sh); do
    old_rev=$(
      eval "$(git show "$commit:scripts/versions.sh" 2>/dev/null | grep -E '^(DARKLINE_TAG|RUNE_REV)=[A-Za-z0-9._-]+$')"
      revision "$folder"
    )
    git -C "$folder" cat-file -e "$old_rev^{commit}" 2>/dev/null || continue
    if same_patch <(changes "$folder" "$old_rev" "$tree") <(git show "$commit:patches/$folder.patch" 2>/dev/null); then
      [ "$old_rev" = "$rev" ] || moved=1
      return
    fi
  done
  # As upstream has it, which is how a new worktree starts.
  if [ "$tree" = "$(git -C "$folder" rev-parse 'HEAD^{tree}')" ] &&
    [ -n "$(git -C "$folder" branch -r --contains HEAD)" ]; then
    moved=1
    return
  fi
  state=diverged
}

diverged() { # folder
  cat >&2 <<END
$1/ has changes that are not in patches/, and they are not made on the current patches/$1.patch
(it changed since, by a pull or another branch). Nothing was touched. Either
  - keep them: go back to the commit they were made on, \`just patches\`, commit, and merge or rebase that, or
  - drop them: delete $1/ and run \`just setup\`, or
  - if they do contain the current patches: \`just patches force\`.
END
}

# Brings a clone that is behind to patches/. Only files that differ are written, so Cargo builds only those again.
update() { # folder; `tree` and `moved` from compare
  local folder=$1 rev index target path entry
  rev=$(revision "$folder")
  index=$(git_dir "$folder")/patches-index
  git -C "$folder" cat-file -e "$rev^{commit}" 2>/dev/null ||
    git -C "$folder" fetch -q --depth 1 origin "$rev$([ "$folder" = rune ] || echo ":$rev")"
  target=$(
    set -e
    export GIT_INDEX_FILE=$index.new
    git -C "$folder" read-tree "$rev"
    git -C "$folder" apply --cached "$PWD/patches/$folder.patch"
    # setup.sh and Cargo wrote into these two; they fit as long as the revision is the same.
    if [ "$folder" = darkline ] && [ -z "$moved" ]; then
      for path in .cargo/config.toml Cargo.lock; do
        entry=$(git -C "$folder" ls-tree "$tree" -- "$path")
        [ -z "$entry" ] || echo "$entry" | git -C "$folder" update-index --index-info
      done
    fi
    git -C "$folder" write-tree
  )
  rm -f "$index.new"
  GIT_INDEX_FILE=$index git -C "$folder" read-tree -m -u "$tree" "$target"
  note_base "$folder"
  echo "$folder/ is now at patches/$folder.patch"
}

# Darkline builds with the Rune beside it.
link_rune() {
  ! grep -q 'patch."https://github.com/anomalyco/rune"' darkline/.cargo/config.toml || return 0
  {
    printf '\n[patch."https://github.com/anomalyco/rune"]\n'
    for toml in rune/crates/*/Cargo.toml rune/themes/*/Cargo.toml; do
      name=$(sed -n 's/^name = "\(.*\)"/\1/p' "$toml" | head -1)
      if grep -q "name = \"$name\"" darkline/Cargo.lock; then
        echo "$name = { path = \"../$(dirname "$toml")\" }"
      fi
    done
  } >> darkline/.cargo/config.toml
}

update_clones() {
  local folder
  # Both are looked at before either is changed.
  for folder in rune darkline; do
    compare "$folder"
    [ "$state" != diverged ] || { diverged "$folder"; return 1; }
  done
  for folder in rune darkline; do
    compare "$folder"
    case $state in
      same) note_base "$folder" ;;
      behind) update "$folder" ;;
    esac
    rm -f "$(git_dir "$folder")/patches-index"
  done
  link_rune
}

if [ "${BASH_SOURCE[0]}" = "$0" ]; then
  [ -d darkline ] && [ -d rune ] || { echo "run \`just setup\` first" >&2; exit 1; }
  update_clones
fi
