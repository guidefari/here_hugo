---
title: "NixOS: philosophy, architecture, and the problems it tries to solve"
description: "How NixOS treats an operating system as a build artifact, why it breaks Linux filesystem habits, and what you trade for rollbacks and reproducibility."
date: "2026-12-25"
tags: ["linux", "nixos", "nix", "systems"]
draft: false
---

> Agent-written research note. Evidence cutoff: 25 December 2026. Based on Eelco Dolstra's 2006 PhD thesis, the 2010 NixOS JFP paper, the NixOS Manual, and the Nix Reference Manual.

NixOS is a Linux distribution built from a declarative configuration rather than imperative commands. Instead of mutating `/usr` and `/etc` in place over time, you describe your packages, services, users, and kernel settings in files, and Nix builds the entire operating system as an immutable output. [2][4] This note covers the problems NixOS tries to fix, how its layers fit together, and the trade-offs beginners usually run into first.

## The problem NixOS is trying to solve

On a conventional Linux distribution (Ubuntu, Fedora, Arch), administering a machine is imperative. You install packages with `apt` or `pacman`, edit files in `/etc`, add PPAs or third-party scripts, and run upgrades that overwrite `/usr/bin` and `/usr/lib` in place.

In his 2006 PhD thesis and the 2010 *NixOS* paper, Eelco Dolstra and co-authors targeted four structural failures of that model: [1][2]

| Failure mode | Conventional Linux | NixOS |
| --- | --- | --- |
| **Configuration drift** | A machine's state is the accumulated history of every command and manual edit since install | System configuration is generated from declarative `.nix` files |
| **Dependency conflicts** | Shared paths like `/usr/lib` hold one version of a library at a time, so upgrading one package can break another | Every package lives in its own hash-prefixed directory; multiple versions coexist |
| **Partial upgrades** | A crash or power loss mid-upgrade can leave `/usr` and `/etc` half-old, half-new | The new system is built completely in `/nix/store` before anything switches |
| **Unreliable rollbacks** | Downgrading packages rarely restores prior config files or exact transitive dependencies | Previous system snapshots stay on disk and appear in the boot menu |

The goal is reproducibility: if you copy your configuration to a fresh machine (or rebuild after a disk failure), you get the same packages, services, kernel settings, and `/etc` files rather than an approximation from memory. [2][4]

## Nix, Nixpkgs, and NixOS are three different things

Beginners often see "Nix" used for everything. Separating the three layers makes the docs much easier to read: [1][2][3][4]

| Layer | What it is | Where it runs |
| --- | --- | --- |
| **Nix** | A lazy functional language and a build/package manager that writes outputs into `/nix/store` | Linux and macOS (you do not need NixOS to use Nix) |
| **Nixpkgs** | A large Git repository of Nix build recipes (packages) and NixOS service modules | Used by both standalone Nix and NixOS |
| **NixOS** | A Linux distribution that uses Nix and Nixpkgs to build and activate the entire OS | Linux machines and VMs |

Nix came first (Dolstra's 2003–2006 PhD research at Utrecht University on purely functional software deployment). [1] NixOS came second (published at ICFP 2008 and in the *Journal of Functional Programming* in 2010), applying the exact same model to the Linux kernel, initrd, systemd units, user accounts, and `/etc`. [2]

## The core idea: treat the OS like a build artifact

Nix borrows its mental model from purely functional programming: building a package behaves like calling a pure function. Given the same inputs (source tarball, compiler, build flags, and dependencies), it produces an immutable output directory in `/nix/store`. [1][3]

Every entry in `/nix/store` begins with a cryptographic hash derived from all of its build inputs: [3]

```text
/nix/store/5rnfzla9kcx4mj5zdc...-firefox-134.0/
           ^^^^^^^^^^^^^^^^^^^^
           hash of source + compiler + flags + all dependencies
```

Four properties follow directly from that store layout:

1. **No overwrites.** Changing a compile flag or updating OpenSSL produces a *new* store path with a different hash. The old path is untouched, so two programs can depend on two incompatible versions of the same library at the same time. [1][3]
2. **Explicit dependencies.** Builds run in an isolated sandbox without access to `/usr` or `/lib` (and without network access unless an output hash is declared ahead of time). If a recipe forgets to declare a dependency, the build fails instead of silently picking up whatever happened to be installed on the developer's machine. [1][3]
3. **Binary caching falls out naturally.** Because the store path hash identifies the exact build inputs, Nix can ask a binary cache (`cache.nixos.org` by default) whether that path was already built. If so, it downloads the prebuilt output instead of compiling from source. [3]
4. **Config files are store artifacts too.** On NixOS, files like `sshd_config`, systemd unit files, and firewall rules are generated by Nix into `/nix/store` and linked into `/etc`, so changing a service option is just another build. [2][4]

## How a system change actually works

On a standard NixOS installation, your machine is described by `/etc/nixos/configuration.nix` (plus `/etc/nixos/hardware-configuration.nix`, generated at install time for your disks and kernel modules). [4]

A small `configuration.nix` looks like this:

```nix
{ pkgs, ... }:
{
  imports = [ ./hardware-configuration.nix ];

  networking.hostName = "workstation";
  services.openssh.enable = true;

  environment.systemPackages = with pkgs; [
    git
    ripgrep
    neovim
  ];

  system.stateVersion = "25.11";
}
```

Each option (`services.openssh.enable`, `networking.hostName`, etc.) is defined by the **NixOS module system**, which merges your files, type-checks every option, and compiles the whole description into one top-level system derivation. [4]

<figure class="diagram" aria-labelledby="nixos-rebuild-caption">
<p class="diagram-title">What happens when you run nixos-rebuild switch</p>
<ol class="d-flow has-edges">
<li class="d-node"><em class="d-tag">Source</em><b><code>configuration.nix</code></b><span>Your options + Nixpkgs modules</span></li>
<li class="d-edge">evaluates to</li>
<li class="d-node"><em class="d-tag">Build plan</em><b>System derivation</b><span>Exact graph of kernel, packages, and <code>/etc</code></span></li>
<li class="d-edge">builds / fetches</li>
<li class="d-node is-plain"><em class="d-tag">Immutable output</em><b><code>/nix/store/...-nixos-system</code></b><span>Complete OS tree, read-only on disk</span></li>
<li class="d-edge">activates</li>
<li class="d-node"><em class="d-tag">Live system</em><b>Generation N</b><span>Updates boot menu, symlinks, and systemd units</span></li>
</ol>
<figcaption id="nixos-rebuild-caption">If evaluation or compilation fails at step 1–3, the running system and boot menu are untouched.</figcaption>
</figure>

There are three `nixos-rebuild` subcommands worth knowing on day one: [4]

| Command | Adds boot entry? | Applies immediately? | When to use it |
| --- | --- | --- | --- |
| `sudo nixos-rebuild switch` | Yes | Yes | Normal changes you want to keep |
| `sudo nixos-rebuild test` | No | Yes | Risky changes (networking, display, firewall); a reboot undoes them |
| `sudo nixos-rebuild boot` | Yes | No | Kernel or big updates you want to take effect on the next reboot |

## Generations, rollbacks, and garbage collection

Every `switch` or `boot` creates a numbered **generation** (a symlink under `/nix/var/nix/profiles/system` pointing to that build's system directory in `/nix/store`) and registers it in your bootloader (GRUB or `systemd-boot`). [4]

<figure class="diagram" aria-labelledby="nixos-generations-caption">
<p class="diagram-title">Two generations side by side in /nix/store</p>
<div class="d-lanes">
<div class="d-lane">
<p class="d-lane-name">Generation 42 (active)</p>
<ol class="d-flow has-edges">
<li class="d-node is-plain"><em class="d-tag">Profile link</em><b><code>system-42-link</code></b><span>Default boot entry &amp; <code>/run/current-system</code></span></li>
<li class="d-edge">points to</li>
<li class="d-node"><em class="d-tag">Store closure</em><b><code>/nix/store/a8c...-nixos-system</code></b><span>New kernel, packages, and generated <code>/etc</code></span></li>
</ol>
</div>
<div class="d-lane">
<p class="d-lane-name">Generation 41 (fallback)</p>
<ol class="d-flow has-edges">
<li class="d-node is-sealed"><em class="d-tag">Profile link</em><b><code>system-41-link</code></b><span>Still selectable in boot menu or via <code>--rollback</code></span></li>
<li class="d-edge">points to</li>
<li class="d-node is-sealed"><em class="d-tag">Store closure</em><b><code>/nix/store/3f1...-nixos-system</code></b><span>Previous OS snapshot, untouched on disk</span></li>
</ol>
</div>
</div>
<figcaption id="nixos-generations-caption">Rolling back flips the symlink and runs the older generation's activation script, without re-downloading or reinstalling packages.</figcaption>
</figure>

If an update breaks graphics or refuses to boot, you reboot and pick the previous generation in the boot menu, or run `sudo nixos-rebuild switch --rollback` from a running shell. [4]

Two catches to keep in mind:

- **Old generations consume disk space.** Because every kept generation acts as a garbage-collection root protecting its store paths from deletion, `/nix/store` grows over time until you prune old generations (for example `sudo nix-collect-garbage --delete-older-than 30d`, or automatically via `nix.gc.automatic = true`). [4]
- **User and database state is not rolled back.** NixOS manages the OS, packages, and `/etc`, not mutable state in `/home` or `/var/lib`. If an upgraded PostgreSQL or app migrates its on-disk data format, rolling back the NixOS generation reverts the binary, not the migrated files. [2][4]

## Channels, flakes, and Home Manager

Three ecosystem names show up in almost every NixOS guide and forum post:

- **Channels (`nix-channel`)** are the traditional way NixOS tracks a Nixpkgs branch (such as `nixos-25.11` or `nixos-unstable`). Channels are mutable state stored outside your config folder, so two machines using the same `configuration.nix` can build slightly different package versions if their channels were updated on different days. [3][4]
- **Flakes (`flake.nix` + `flake.lock`)** pin exact Git commits and hashes for `nixpkgs` and any other inputs in a lockfile right next to your config (similar to `package.json` and `bun.lock`). Flakes are still marked experimental in upstream Nix, though much of the community uses them for reproducible multi-machine configs. [3]
- **Home Manager** is a community project (separate from core NixOS) that extends the declarative model into `$HOME` for dotfiles, shell configs, and user-level packages. You do not need it to start; plain `configuration.nix` is enough for a working system.

## The trade-offs (where beginners hit walls)

The same isolation and immutability that give NixOS rollbacks also break several standard Linux habits:

1. **Random precompiled binaries do not run out of the box.** Because NixOS puts libraries in `/nix/store` instead of `/usr/lib` and `/lib64`, downloading a Linux binary from a GitHub release often fails because its hardcoded dynamic linker (`/lib64/ld-linux-x86-64.so.2`) does not exist. [4] The standard escape hatches are using the Nixpkgs package instead, enabling `programs.nix-ld` to provide a dynamic linker shim, or running the program inside a `buildFHSEnv` sandbox. [4]
2. **You cannot quick-edit `/etc` to test a tweak.** Files NixOS generates under `/etc` are symlinks into the read-only `/nix/store`. Changes go through your `.nix` config and `nixos-rebuild`, which is great for discipline and occasionally tedious when debugging. [4]
3. **Avoid `nix-env -i` on NixOS.** The legacy imperative `nix-env` command installs packages outside `configuration.nix`, reintroducing the drift NixOS was meant to eliminate. Put permanent tools in `environment.systemPackages`, and use temporary shells (`nix-shell -p jq` or `nix shell nixpkgs#jq`) for one-off commands. [3][4]
4. **Learning curve and error messages.** Nix is a lazy, untyped functional language whose module-evaluation errors can be verbose and unfamiliar at first, and online answers mix older channel/CLI commands (`nix-shell`, `nix-build`) with newer unified commands (`nix develop`, `nix build`). [3]

## Limitations

- This is a conceptual overview, not a Nix language tutorial or installation walkthrough.
- It does not cover writing custom derivations, cross-compilation, remote deployment tools, or comparisons with other immutable Linux approaches (such as Fedora Silverblue / OSTree or `bootc`).
- Flakes status and `system.stateVersion` examples reflect upstream documentation as of the evidence cutoff; check the current NixOS Manual for the latest release branch.

## Sources

All accessed on 25 December 2026.

1. Eelco Dolstra, [The Purely Functional Software Deployment Model](https://edolstra.github.io/pubs/phd-thesis.pdf) (PhD thesis, Utrecht University, 2006)
2. Eelco Dolstra, Andres Löh, and Nicolas Pierron, [NixOS: A Purely Functional Linux Distribution](https://edolstra.github.io/pubs/nixos-jfp-final.pdf) (Journal of Functional Programming, 2010)
3. Nix contributors, [Nix Reference Manual](https://nix.dev/manual/nix/latest/)
4. NixOS contributors, [NixOS Manual (stable)](https://nixos.org/manual/nixos/stable/)
5. NixOS contributors, [NixOS Learn](https://nixos.org/learn/)
6. Nix documentation team, [nix.dev](https://nix.dev/)
