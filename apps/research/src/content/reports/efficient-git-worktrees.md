---
title: "Save disk space across Git worktrees"
description: "What Git already shares, where copy-on-write helps, and why APFS versus Btrfs is more useful than Linux versus macOS."
date: "2026-11-30"
tags: ["git", "linux", "macos", "bun"]
draft: false
---

> Agent-written research. Evidence cutoff: 2026-11-30. Based on public documentation and source inspection, without device benchmarks or measured savings. Rolling documentation can describe features newer than an installed tool.

Git worktrees already save the space of repeated repository object databases. Their checked-out files, dependency installations and build outputs need separate attention. **Copy-on-write can share file data while keeping later writes independent**, and macOS already supports it through APFS clones. Linux adds useful choices, especially Btrfs writable subvolume snapshots, but ordinary ext4 does not offer per-file reflinks. Start by measuring which directories cost space and using your package manager's existing cache. A filesystem migration is a large first step for a problem that might be a repeated build directory. ([Git](https://git-scm.com/docs/git-worktree), [Apple](https://developer.apple.com/documentation/foundation/about-apple-file-system), [Btrfs](https://btrfs.readthedocs.io/en/latest/Subvolumes.html), [ext4 source](https://raw.githubusercontent.com/torvalds/linux/master/fs/ext4/file.c))

## Git shares history; each checkout still has a cost

A linked worktree has its own `HEAD`, index and working files. Its `.git` file points into a private administrative directory in the common repository. Objects and ordinary branch refs are shared. Ignoring `node_modules` or a build directory does not make Git share those directories. ([Git worktree details](https://git-scm.com/docs/git-worktree#_details))

```text
Common Git store
  objects and ordinary refs
       |
       +-- worktree A
       |     private HEAD and index
       |     working files
       |     local install and outputs
       |
       +-- worktree B
             private HEAD and index
             working files
             local install and outputs

Package and build caches can share more,
under their own tools' rules.
```

The next saving depends on what is large. **Sparse checkout reduces the tracked files present in each tree.** Cone mode selects directories and also keeps files in their ancestors and at the repository root. Include the workspace sources and configuration your build needs. Sparse checkout can delete ignored files in directories removed from its selection, so applying it to an existing checkout needs a review of local assets and configuration. Git supports `worktree add --no-checkout` for setting up sparsity before populating a new tree. ([Sparse checkout](https://git-scm.com/docs/git-sparse-checkout), [worktree options](https://git-scm.com/docs/git-worktree#_options))

Partial clone reduces the objects held in the common repository, fetching missing ones on demand. It needs remote access when a required object is absent; populating more branches can consume the initial saving. Shallow clones instead truncate history. Neither addresses a large ignored build directory. ([Partial clone](https://git-scm.com/docs/partial-clone), [clone manual](https://git-scm.com/docs/git-clone))

## Copy-on-write needs both filesystem and tool support

A reflink, or APFS clone, creates a separate file whose data blocks initially share storage with the source. Subsequent writes allocate private data. A **hardlink refers to the same file**: an in-place write through either name changes it for both. A snapshot captures a filesystem-defined scope at a point in time. Deduplication finds already duplicated data and arranges sharing afterward, or during writes when explicitly supported and enabled. Git's object database is a separate content-addressed store; its sharing does not extend automatically to checked-out files. ([Linux clone API](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [GNU links](https://www.gnu.org/software/coreutils/manual/html_node/ln-invocation.html), [Btrfs deduplication](https://btrfs.readthedocs.io/en/latest/Deduplication.html))

| Storage | Useful mechanism | Important boundary |
| --- | --- | --- |
| macOS APFS | Independently writable file clones | Source and destination must be on the same APFS volume |
| Linux Btrfs | File reflinks and writable subvolume snapshots | An ordinary directory cannot directly serve as a snapshot source |
| Linux XFS | File reflinks | The filesystem needs the reflink format feature |
| Ordinary upstream ext4 | No per-file reflink implementation in inspected source | A storage-layer snapshot underneath ext4 is a different facility |
| OpenZFS on Linux | Block cloning, including `FICLONE` in inspected 2.4.4 | Requires pool support and enabled cloning; do not assume older releases behave identically |

Sources: [APFS](https://developer.apple.com/documentation/foundation/about-apple-file-system), [Btrfs snapshots](https://btrfs.readthedocs.io/en/latest/btrfs-subvolume.html), [XFS format](https://man7.org/linux/man-pages/man8/mkfs.xfs.8.html), [ext4 operations](https://raw.githubusercontent.com/torvalds/linux/master/fs/ext4/file.c), [OpenZFS 2.4.4](https://raw.githubusercontent.com/openzfs/zfs/zfs-2.4.4/module/os/linux/zfs/zpl_file_range.c).

This explains the useful part of the Linux claim. A deliberately arranged Btrfs subvolume can hold a checkout and selected local state, then produce a writable snapshot without copying every file's data. Nested subvolumes form snapshot boundaries. APFS snapshots are read-only and cover a volume, so they are less convenient for branching one repository directory. **APFS file clones already provide the independently writable copies most Mac development needs.** Separate APFS volumes sharing a container's free space still cannot clone files across their volume boundary. ([Btrfs](https://btrfs.readthedocs.io/en/latest/Subvolumes.html), [Apple snapshots](https://support.apple.com/guide/disk-utility/view-apfs-snapshots-dskuf82354dc/mac), [Apple cloning](https://developer.apple.com/documentation/foundation/about-apple-file-system))

The copy command matters too. GNU `cp --reflink=always` fails when it cannot clone; `--reflink=auto` permits a full-copy fallback. Apple's `/bin/cp -c` also permits fallback, so its successful exit does not prove block sharing. These are file-copy facilities, not commands that register Git worktrees. Never substitute a hardlink tree such as `cp -al` for independently writable source. ([GNU cp](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html), [Apple cp](https://raw.githubusercontent.com/apple-oss-distributions/file_cmds/main/cp/cp.1))

## CoW worktree helpers exist, with correctness obligations

**Verified Git 2.56.1 does not automatically reflink its checkout**, and the fetched upstream `master` implementation also lacked that path. An October 2026 proposal adds `git worktree add --reflink`, including Linux and macOS support. A mailing-list patch is evidence of work in progress, not a released option to rely on. ([Git 2.56.1 source](https://raw.githubusercontent.com/git/git/v2.56.1/builtin/worktree.c), [upstream source](https://raw.githubusercontent.com/git/git/master/builtin/worktree.c), [proposal](https://lore.kernel.org/git/a163f737af090cc00e4c93a068df54d6a6ecd7ec.1792567061.git.gitgitgadget%40gmail.com/))

The existing [onnimonni/git-cow](https://github.com/onnimonni/git-cow) wrapper documents a concrete approach: let Git register a tree with `--no-checkout`, clone eligible files, construct its index for the target revision and run the normal post-checkout hook. It documents selected ignored-cache copying and exclusions for path-bound or live state, including virtual environments and CMake builds. Those are maintainer claims; this research did not install or audit the helper. Its handling of dirty files, filters, index timestamps and branch differences deserves review before adoption.

Copying an entire linked checkout also copies its `.git` pointer, leaving two directories pointing to the same worktree identity. A filesystem snapshot has the same registration problem. A correct helper must preserve a distinct registration and reconcile the target revision and index. For a small experiment, ordinary Git registration followed by selective CoW copying of a known-compatible cache is easier to inspect than a homemade whole-checkout cloning tool. Copying ignored state also needs an explicit decision about secrets and local configuration. ([Git metadata](https://git-scm.com/docs/git-worktree#_details), [git-cow design](https://raw.githubusercontent.com/onnimonni/git-cow/main/README.md))

Post-hoc tools exist too. Btrfs documents **BEES** and **duperemove** for out-of-band deduplication. On macOS, [Hyperspace](https://hypercritical.co/hyperspace/#faq) finds identical files and replaces redundant storage with APFS clones. They solve existing duplication, with scanning and file-coordination costs. OpenZFS 2.4.4 supports cloning on Linux but explicitly rejects `FIDEDUPERANGE`, so support for generic Linux dedupe tools does not follow from its reflink support. ZFS's own deduplication is another mechanism with metadata and memory costs; its manual recommends leaving it off unless needed. ([Btrfs tools](https://btrfs.readthedocs.io/en/latest/Deduplication.html), [ZFS implementation](https://raw.githubusercontent.com/openzfs/zfs/zfs-2.4.4/module/os/linux/zfs/zpl_file_range.c), [ZFS dedup property](https://openzfs.github.io/openzfs-docs/man/v2.4/7/zfsprops.7.html#dedup))

## Let Bun share packages and keep mutable outputs local

For a Bun project, start with normal installs and the existing global package cache. Bun documents hardlinks as its default Linux backend and `clonefile` on macOS, with copying as fallback. Mac installations can therefore already share package blocks while isolating later writes. Linux hardlinked package files need to remain immutable outside supported package-manager operations: in-place writes can affect other links. The isolated linker describes dependency resolution, not a guarantee of physical write isolation. ([Bun cache](https://bun.sh/docs/pm/global-cache), [isolated installs](https://bun.sh/docs/pm/isolated-installs))

Bun's current docs also describe an **optional global virtual store**, off by default and limited to its isolated linker. It shares eligible dependency-graph entries, with project-local exclusions for patches, trusted lifecycle-script packages and local/workspace dependency cases. The page does not establish a minimum released Bun version, so verify your installed release before considering it. Removing the cache with `bun pm cache rm` also removes this store and breaks dependent project symlinks until reinstallation. That changes cache maintenance from a download concern into an installation-lifetime concern. ([Bun global store](https://bun.sh/docs/pm/global-store))

There is no need to change package managers just for this. pnpm offers content sharing and optional global virtual stores too; npm's shared download cache alone does not establish shared installed-file blocks. A hand-made symlink to another worktree's whole `node_modules` bypasses the package manager's graph and mutation rules. Matching lockfiles do not establish compatibility for workspace paths, native builds, patches or postinstall outputs. ([pnpm imports](https://pnpm.io/settings/node-modules#packageimportmethod), [pnpm stores](https://pnpm.io/settings/node-modules#virtualstoretype), [npm cache](https://docs.npmjs.com/cli/v11/commands/npm-cache), [Bun exclusions](https://bun.sh/docs/pm/global-store))

Share supported build caches when their keys include the inputs that affect results. Current Turborepo docs describe automatic local-cache sharing across Git worktrees, while warning that cached outputs containing absolute paths can point to the wrong checkout; an explicit `cacheDir` opts out. Metro has separate transform and file-map caches, and symlink targets must be visible through `projectRoot` and `watchFolders`. Check installed tool versions and configuration. Keep live build directories, generated clients and native intermediates separate by default; CoW does not validate their toolchain, ABI or embedded paths. ([Turbo caching](https://turborepo.com/docs/crafting-your-repository/caching), [Metro configuration](https://metrobundler.dev/docs/configuration/))

## Measure the extra allocation before changing the setup

These read-only checks identify the Git layout and, on Linux, the filesystem backing the current checkout:

```sh
git --version
git worktree list --porcelain
git rev-parse --git-common-dir
git rev-parse --git-dir
findmnt -T . -o TARGET,SOURCE,FSTYPE,OPTIONS
```

On macOS, Disk Utility identifies the relevant APFS volume. Inspect the package-cache location separately: being on the same SSD does not establish clone eligibility. A filesystem name alone also cannot prove that a particular copy will share blocks. An authorized capability test would use a nonempty disposable file in the intended source and destination locations, with allocation inspection rather than copy speed as evidence. No such test was run here. ([Git paths](https://git-scm.com/docs/git-worktree), [Linux clone requirements](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [Apple clone requirements](https://raw.githubusercontent.com/apple-oss-distributions/xnu/main/bsd/man/man2/clonefile.2))

**A directory's apparent size is not its extra physical cost.** GNU `du` normally counts hardlinked files once within one invocation; separate invocations can each count the same file. Distinct CoW files can each report blocks that are physically shared. Symlinked stores need counting at their destination, once. Btrfs offers `btrfs filesystem du` for exclusive and shared extents. Apple's documented `du` interface lacks an equivalent APFS clone-family breakdown. ([GNU du](https://www.gnu.org/software/coreutils/manual/html_node/du-invocation.html), [Btrfs accounting](https://btrfs.readthedocs.io/en/latest/btrfs-filesystem.html), [Apple du](https://raw.githubusercontent.com/apple-oss-distributions/file_cmds/main/du/du.1))

A useful comparison would hold revision and dependency state constant, then record logical size, filesystem allocation change and the effect of a representative build. Include cache growth and snapshot retention. This is a proposed experiment, not a benchmark result. Later writes consume private blocks, snapshots retain old ones, and clones remain dependent on the same underlying storage for shared data. Leave capacity for divergence and keep independent backups. ([Linux CoW allocation](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [snapshot accounting](https://openzfs.github.io/openzfs-docs/man/v2.4/7/zfsprops.7.html#used), [GNU shared-block warning](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html))

Routine cleanup deserves similar restraint. `git worktree prune` removes stale administrative records, not live dependency or build directories. Git warns against assuming `gc --aggressive` is worthwhile, and `--prune=now` adds risk with concurrent writers. Neither is a sensible first response to an unmeasured disk-space problem. ([Worktree prune](https://git-scm.com/docs/git-worktree), [Git GC](https://git-scm.com/docs/git-gc))

## Conclusion

For a Bun-based workflow, I would keep the current filesystem and linker, retain a separate install graph and mutable outputs per worktree, then measure the cost of adding another checkout. If tracked files account for that cost, investigate sparse checkout or a reviewed CoW helper. If generated state dominates, first check the build tool's supported cache sharing. Btrfs becomes a stronger reason to choose Linux when writable subvolume snapshots are themselves part of the desired workflow. APFS already covers file cloning without that migration.
