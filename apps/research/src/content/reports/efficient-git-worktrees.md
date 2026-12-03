---
title: "Save disk space across Git worktrees"
description: "How Git worktrees share storage, how APFS and Btrfs handle copies, and where package and build caches save space."
date: "2026-11-30"
tags: ["git", "linux", "macos", "bun"]
draft: false
---

> Agent-written research. Evidence cutoff: 2026-11-30. Sources: public documentation and source code. No device benchmarks or disk savings measured. Documentation may describe features newer than your installed version.

Git worktrees share one repository object database. Each checkout still takes space for working files and anything you install or build there. **Copy-on-write lets separate files share data blocks until someone writes to them.** macOS supports this through APFS clones. On Linux, Btrfs also offers [writable subvolume snapshots](https://btrfs.readthedocs.io/en/latest/Subvolumes.html). Ordinary ext4 has no [per-file reflinks](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html): its [file operations](https://github.com/torvalds/linux/blob/master/fs/ext4/file.c) lack the `remap_file_range` handler for cloning. ([Git](https://git-scm.com/docs/git-worktree), [Apple](https://developer.apple.com/documentation/foundation/about-apple-file-system))

## What Git worktrees share

A linked worktree has its own `HEAD`, index and working files. Its `.git` file points into a private administrative directory in the common repository, which holds the shared objects and ordinary branch refs. Git leaves ignored directories such as `node_modules` and build outputs to each checkout. ([Git worktree details](https://git-scm.com/docs/git-worktree#_details))

<figure class="diagram">
<p class="diagram-title">One history store, two checkouts</p>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 310" width="360" role="img" aria-labelledby="wt-store-title wt-store-desc" style="display:block;margin-inline:auto;font:16px system-ui,sans-serif">
<title id="wt-store-title">What two Git worktrees share</title>
<desc id="wt-store-desc">Both worktrees use one Git object store. Each has its own HEAD, index, working files, dependencies and build outputs. Package and build tools may separately share caches.</desc>
<rect x="40" y="8" width="280" height="62" rx="8" fill="var(--theme-panel)" stroke="currentColor"/>
<text x="180" y="34" text-anchor="middle" fill="currentColor" font-weight="650">Shared Git store</text>
<text x="180" y="56" text-anchor="middle" fill="currentColor" font-size="14">objects + ordinary branch refs</text>
<path d="M180 70 V92 M85 110 V92 H275 V110" fill="none" stroke="currentColor" stroke-width="2"/>
<g fill="var(--theme-panel)" stroke="currentColor">
<rect x="5" y="110" width="165" height="148" rx="8"/>
<rect x="190" y="110" width="165" height="148" rx="8"/>
</g>
<g fill="currentColor" text-anchor="middle">
<text x="87" y="139" font-weight="650">Worktree A</text>
<text x="272" y="139" font-weight="650">Worktree B</text>
<text x="87" y="173">HEAD + index</text>
<text x="272" y="173">HEAD + index</text>
<text x="87" y="202">working files</text>
<text x="272" y="202">working files</text>
<text x="87" y="231">install + build</text>
<text x="272" y="231">install + build</text>
<text x="180" y="293" font-size="14">Caches share through their own tools.</text>
</g>
</svg>
<figcaption>Adding worktree B reuses Git's history. Files written into B still take space, unless the filesystem or another tool shares their storage.</figcaption>
</figure>

**Try the distinction:** installing dependencies in B does not put them in Git's shared store. The package manager may share them through its own cache.

Sparse checkout reduces the tracked files in each tree. Cone mode selects directories and keeps files in their ancestors and at the repository root. Your selection needs to include the workspace sources and configuration required by the build. Before applying it to an existing checkout, check for local assets: sparse checkout can delete ignored files in directories you remove from its selection. With a new tree, `worktree add --no-checkout` lets you configure sparsity before Git writes the files. ([Sparse checkout](https://git-scm.com/docs/git-sparse-checkout), [worktree options](https://git-scm.com/docs/git-worktree#_options))

<details class="supporting-notes">
<summary>How partial and shallow clones change this</summary>

Partial clone keeps fewer objects in the common repository and fetches missing ones on demand, so it needs remote access when a required object is absent. Checking out more branches can use up the space it initially saved. Shallow clones truncate history. Both leave ignored build directories untouched. ([Partial clone](https://git-scm.com/docs/partial-clone), [clone manual](https://git-scm.com/docs/git-clone))

</details>

## Filesystem support for copy-on-write

A reflink, or APFS clone, creates a separate file that initially shares data blocks with the source. Writes allocate private blocks. With a hardlink, both names refer to the same file, so an in-place write changes what you read through either name.

<figure class="diagram">
<p class="diagram-title">Follow an in-place write</p>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 454" width="360" role="img" aria-labelledby="wt-write-title wt-write-desc" style="display:block;margin-inline:auto;font:16px system-ui,sans-serif">
<title id="wt-write-title">Hardlinks and copy-on-write behave differently when edited</title>
<desc id="wt-write-desc">With hardlinks, paths A and B reach the same file, so an in-place edit through B changes what A reads. With copy-on-write, two distinct files initially share blocks. After B changes its middle block, A reads blocks one, two and three, while B reads one, a new block and three. Only the changed block needs private storage.</desc>
<g fill="currentColor">
<text x="8" y="25" font-weight="650">Hardlinks: same file</text>
<text x="8" y="68">path A</text>
<text x="8" y="108">path B</text>
</g>
<path d="M72 62 H112 V82 H154 M72 102 H112 V82" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="154" y="54" width="194" height="56" rx="8" fill="var(--theme-panel)" stroke="currentColor" stroke-width="2"/>
<text x="251" y="88" text-anchor="middle" fill="currentColor">one edited file</text>
<text x="8" y="143" fill="currentColor" font-size="14">Both paths read the edit.</text>
<path d="M8 163 H352" stroke="var(--theme-border-strong)"/>
<text x="8" y="197" fill="currentColor" font-weight="650">Copy-on-write: separate files</text>
<text x="8" y="232" fill="currentColor" font-size="14">Before: A and B share all three blocks.</text>
<rect x="72" y="250" width="216" height="38" rx="6" fill="var(--theme-panel)" stroke="currentColor"/>
<path d="M144 250 V288 M216 250 V288" stroke="currentColor"/>
<g fill="currentColor" text-anchor="middle">
<text x="108" y="275">1</text><text x="180" y="275">2</text><text x="252" y="275">3</text>
</g>
<text x="8" y="321" fill="currentColor" font-size="14">After B edits the middle block:</text>
<g fill="var(--theme-panel)" stroke="currentColor">
<rect x="72" y="340" width="216" height="38" rx="6"/>
<rect x="144" y="398" width="72" height="38" rx="6" stroke-dasharray="4 3" stroke-width="2"/>
</g>
<path d="M144 340 V378 M216 340 V378 M46 416 H72 V378 M216 416 H288 V378" fill="none" stroke="currentColor"/>
<g fill="currentColor">
<text x="8" y="365">A</text><text x="8" y="423">B</text>
<text x="108" y="365" text-anchor="middle">1</text>
<text x="180" y="365" text-anchor="middle">2</text>
<text x="252" y="365" text-anchor="middle">3</text>
<text x="180" y="423" text-anchor="middle" font-weight="650">new 2</text>
</g>
</svg>
<figcaption>A keeps its original data. B still shares blocks 1 and 3; its changed block has private storage. Dashed outline: the new block. This is a simplified block model, not a measured saving.</figcaption>
</figure>

**Predict the result:** if B changes again, should A read the new content? With a reflink, A keeps its own contents. A hardlink to the same file sees an in-place edit. Some editors save by replacing the file instead, so the way you write matters.

A snapshot captures a volume or subvolume at a point in time. Deduplication finds duplicate data and makes it share storage, either afterward or during writes if the filesystem supports and enables that mode. Git shares objects through its own content-addressed store; checked-out files sit outside that store. ([Linux clone API](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [GNU links](https://www.gnu.org/software/coreutils/manual/html_node/ln-invocation.html), [Btrfs deduplication](https://btrfs.readthedocs.io/en/latest/Deduplication.html))

| Filesystem | Mechanism | Requirements and limits |
| --- | --- | --- |
| macOS APFS | Independently writable file clones | Source and destination must be on the same APFS volume |
| Linux Btrfs | File reflinks and writable subvolume snapshots | An ordinary directory cannot directly serve as a snapshot source |
| Linux XFS | File reflinks | The filesystem needs the reflink format feature |
| Ordinary upstream ext4 | No per-file reflink implementation in inspected source | Snapshots require a separate storage layer underneath ext4 |
| OpenZFS on Linux | Block cloning, including `FICLONE` in inspected 2.4.4 | Requires pool support and enabled cloning; older releases may differ |

Sources: [APFS](https://developer.apple.com/documentation/foundation/about-apple-file-system), [Btrfs snapshots](https://btrfs.readthedocs.io/en/latest/btrfs-subvolume.html), [XFS format](https://man7.org/linux/man-pages/man8/mkfs.xfs.8.html), [ext4 operations](https://raw.githubusercontent.com/torvalds/linux/master/fs/ext4/file.c), [OpenZFS 2.4.4](https://raw.githubusercontent.com/openzfs/zfs/zfs-2.4.4/module/os/linux/zfs/zpl_file_range.c).

A Btrfs subvolume can hold a checkout and selected local state. Taking a writable snapshot of it avoids copying every file's data, though nested subvolumes form separate snapshot boundaries. APFS snapshots cover a whole volume and are read-only. For independently writable copies of a repository directory on macOS, APFS offers file clones. Those clones must stay within one volume, even when multiple APFS volumes share a container's free space. ([Btrfs](https://btrfs.readthedocs.io/en/latest/Subvolumes.html), [Apple snapshots](https://support.apple.com/guide/disk-utility/view-apfs-snapshots-dskuf82354dc/mac), [Apple cloning](https://developer.apple.com/documentation/foundation/about-apple-file-system))

<figure class="diagram">
<p class="diagram-title">Choose what the snapshot includes</p>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 350" width="360" role="img" aria-labelledby="wt-snapshot-title wt-snapshot-desc" style="display:block;margin-inline:auto;font:16px system-ui,sans-serif">
<title id="wt-snapshot-title">A Btrfs snapshot stops at nested subvolume boundaries</title>
<desc id="wt-snapshot-desc">A source subvolume contains source code and a nested cache subvolume. Its writable snapshot shares the source code's initial blocks but does not recursively snapshot the nested cache. A copied Git pointer still needs a distinct worktree registration.</desc>
<rect x="8" y="8" width="344" height="142" rx="8" fill="var(--theme-panel)" stroke="currentColor"/>
<g fill="currentColor">
<text x="24" y="37" font-weight="650">Source subvolume</text>
<text x="24" y="70">src/ + checkout files</text>
</g>
<rect x="24" y="91" width="312" height="41" rx="6" fill="var(--theme-bg)" stroke="currentColor" stroke-dasharray="5 4"/>
<text x="180" y="117" text-anchor="middle" fill="currentColor">cache/ (nested subvolume)</text>
<path d="M180 150 V190 M174 183 L180 190 L186 183" fill="none" stroke="currentColor" stroke-width="2"/>
<rect x="8" y="202" width="344" height="134" rx="8" fill="var(--theme-panel)" stroke="currentColor"/>
<g fill="currentColor">
<text x="24" y="232" font-weight="650">Writable snapshot</text>
<text x="24" y="264">src/ initially shares blocks</text>
<text x="24" y="295" font-size="14">Nested cache contents excluded.</text>
<text x="24" y="318" font-size="14">Register a distinct Git worktree.</text>
</g>
</svg>
<figcaption>The subvolume layout sets the snapshot's scope. A snapshot also copies the checkout's Git pointer, so the new directory still needs its own Git worktree identity.</figcaption>
</figure>

GNU `cp --reflink=always` fails if it cannot clone. Both `--reflink=auto` and Apple's `/bin/cp -c` can fall back to a full copy, so a successful exit alone does not prove block sharing. Git still needs to register the new worktree. Avoid `cp -al` for source you intend to edit independently: it creates hardlinks. ([GNU cp](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html), [Apple cp](https://raw.githubusercontent.com/apple-oss-distributions/file_cmds/main/cp/cp.1))

## Copy-on-write worktree helpers

The Git 2.56.1 source and the upstream `master` inspected for this report lack automatic reflink checkout. An October 2026 mailing-list proposal adds `git worktree add --reflink` for Linux and macOS. It had not shipped in the version checked here. ([Git 2.56.1 source](https://raw.githubusercontent.com/git/git/v2.56.1/builtin/worktree.c), [upstream source](https://raw.githubusercontent.com/git/git/master/builtin/worktree.c), [proposal](https://lore.kernel.org/git/a163f737af090cc00e4c93a068df54d6a6ecd7ec.1792567061.git.gitgitgadget%40gmail.com/))

The [onnimonni/git-cow](https://github.com/onnimonni/git-cow) wrapper lets Git register a tree with `--no-checkout`, then clones eligible files and constructs the index for the target revision before running the normal post-checkout hook. Its documentation describes copying selected ignored caches while excluding state tied to paths or running processes, including virtual environments and CMake builds. This report relies on the maintainer's description; I did not install or audit the helper. Its handling of dirty files, filters, index timestamps and branch differences remains unchecked.

Copying or snapshotting an entire linked checkout preserves its `.git` pointer, leaving two directories with the same worktree identity. A helper must register a distinct worktree and make its index match the target revision. Registering through Git first, then cloning a known-compatible cache, gives a smaller experiment to inspect. Review ignored files before copying them, since they may contain secrets or local configuration. ([Git metadata](https://git-scm.com/docs/git-worktree#_details), [git-cow design](https://raw.githubusercontent.com/onnimonni/git-cow/main/README.md))

<details class="supporting-notes">
<summary>Deduplicating files you already have</summary>

Btrfs documents BEES and duperemove for deduplicating existing files. On macOS, [Hyperspace](https://hypercritical.co/hyperspace/#faq) finds identical files and replaces duplicate storage with APFS clones. These tools spend time scanning files and coordinating access to them.

OpenZFS 2.4.4 supports cloning on Linux but rejects `FIDEDUPERANGE`, the interface generic Linux dedupe tools use. ZFS has its own deduplication mechanism, with metadata and memory costs; its manual recommends leaving it off unless needed. ([Btrfs tools](https://btrfs.readthedocs.io/en/latest/Deduplication.html), [ZFS implementation](https://raw.githubusercontent.com/openzfs/zfs/zfs-2.4.4/module/os/linux/zfs/zpl_file_range.c), [ZFS dedup property](https://openzfs.github.io/openzfs-docs/man/v2.4/7/zfsprops.7.html#dedup))

</details>

## Package installations and build caches

Bun installs packages from a global cache using hardlinks by default on Linux and `clonefile` on macOS, with copying as a fallback. APFS clones let Mac installations share package blocks while keeping later writes separate. Editing a hardlinked package file in place on Linux can change it in other installations. Bun's isolated linker controls dependency resolution; it does not guarantee separate writable file data. ([Bun cache](https://bun.sh/docs/pm/global-cache), [isolated installs](https://bun.sh/docs/pm/isolated-installs))

<details class="supporting-notes">
<summary>Bun's optional global virtual store</summary>

Bun also documents an optional global virtual store, off by default and limited to its isolated linker. It shares eligible dependency-graph entries, keeping exceptions local to the project for patches, trusted lifecycle-script packages and some local or workspace dependencies. The page gives no minimum released Bun version, so check support in your installed release. Running `bun pm cache rm` removes this store too, breaking project symlinks that depend on it until you reinstall. ([Bun global store](https://bun.sh/docs/pm/global-store))

</details>

pnpm offers content sharing and optional global virtual stores. npm shares a download cache, which alone says nothing about whether installed files share blocks. Symlinking another worktree's whole `node_modules` bypasses the package manager's dependency graph and rules for changing files. Even with matching lockfiles, workspace paths and native builds can differ, as can patches and postinstall outputs. ([pnpm imports](https://pnpm.io/settings/node-modules#packageimportmethod), [pnpm stores](https://pnpm.io/settings/node-modules#virtualstoretype), [npm cache](https://docs.npmjs.com/cli/v11/commands/npm-cache), [Bun exclusions](https://bun.sh/docs/pm/global-store))

Build caches can share results when their keys include all inputs that affect the output. Turborepo documents automatic local-cache sharing across Git worktrees; setting an explicit `cacheDir` opts out. It warns that cached outputs containing absolute paths can point to the wrong checkout.

Metro keeps separate transform and file-map caches. Its symlink targets must fall within `projectRoot` or `watchFolders`. These behaviours depend on the installed version and configuration. Keep live build directories, generated clients and native intermediates separate unless the tool supports sharing them: copying their blocks cannot fix a mismatched toolchain, ABI or embedded path. ([Turbo caching](https://turborepo.com/docs/crafting-your-repository/caching), [Metro configuration](https://metrobundler.dev/docs/configuration/))

## Measuring disk use

These read-only commands show the Git layout and, on Linux, the filesystem holding the checkout:

```sh
git --version
git worktree list --porcelain
git rev-parse --git-common-dir
git rev-parse --git-dir
findmnt -T . -o TARGET,SOURCE,FSTYPE,OPTIONS
```

On macOS, use Disk Utility to identify the APFS volume. Check the package cache's volume separately, since clones require more than two paths on the same SSD. To test whether a copy shares blocks, use a nonempty disposable file in the intended source and destination locations and inspect storage allocation. Copy speed alone cannot prove sharing. I did not run that test for this report. ([Git paths](https://git-scm.com/docs/git-worktree), [Linux clone requirements](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [Apple clone requirements](https://raw.githubusercontent.com/apple-oss-distributions/xnu/main/bsd/man/man2/clonefile.2))

GNU `du` normally counts hardlinked files once per invocation. Running it separately for each worktree can count the same file more than once. Distinct copy-on-write files can also report blocks they physically share. Count symlinked stores once at their destination. Btrfs provides `btrfs filesystem du` to distinguish exclusive and shared extents; Apple's documented `du` interface lacks an equivalent breakdown for APFS clones. ([GNU du](https://www.gnu.org/software/coreutils/manual/html_node/du-invocation.html), [Btrfs accounting](https://btrfs.readthedocs.io/en/latest/btrfs-filesystem.html), [Apple du](https://raw.githubusercontent.com/apple-oss-distributions/file_cmds/main/du/du.1))

<aside class="context-note">
<p class="context-note-label">Read the block diagram as a storage bill</p>
<p>In the simplified copy-on-write example above, A and B initially use three shared data blocks. Editing B's middle block adds one private block: four data blocks for two files. Adding the sizes of both files would count six blocks. Real filesystems also need metadata and may allocate more than this model shows.</p>
</aside>

To compare setups, keep the revision and dependency state constant. Record logical size and the change in filesystem allocation, then run a representative build and measure again, including cache growth and retained snapshots. This is a proposed experiment; I have no benchmark results.

Writes to cloned files consume private blocks, while snapshots can keep old blocks allocated. Leave room for that growth. Shared blocks also depend on the same storage, so clones still need independent backups. ([Linux CoW allocation](https://man7.org/linux/man-pages/man2/ioctl_ficlone.2.html), [snapshot accounting](https://openzfs.github.io/openzfs-docs/man/v2.4/7/zfsprops.7.html#used), [GNU shared-block warning](https://www.gnu.org/software/coreutils/manual/html_node/cp-invocation.html))

`git worktree prune` removes stale administrative records and leaves live dependency and build directories alone. Git warns that `gc --aggressive` may not justify its cost. Running garbage collection with `--prune=now` risks deleting objects another process is writing. ([Worktree prune](https://git-scm.com/docs/git-worktree), [Git GC](https://git-scm.com/docs/git-gc))

## For a Bun workflow

I would keep the current filesystem and Bun linker while measuring how much space another checkout adds. For large tracked trees, I'd investigate sparse checkout or review a copy-on-write helper. For generated files, I'd check the build tool's cache-sharing support. I'd consider Btrfs specifically for writable subvolume snapshots; APFS already supports file cloning on macOS.
