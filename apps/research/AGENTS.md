# Research authoring

- Research uses Effect UI. Keep init/update/view pure, express side effects as
  Commands or Mounts, and keep runtime boot in `src/research-entry.ts`.
- GPU experiments under `src/gpu/` retain their Foldkit runtime and rendering
  code. The shared entry loads only the runtime for the requested path.
- Use `effect/ui`, `effect/ui/html`, and `effect/ui/kit` from the pinned Effect
  release. Keep Effect and UI DevTools on the same version. The
  development inspector is loopback-only, with dispatch and WebMCP disabled.

- Use the repository's `research` skill for primary-source investigation.
- Load `show-me` when writing or substantially updating reports. Include a small
  visual that explains the mechanism, ownership boundary, or comparison better
  than prose alone. See `.agents/skills/research/SKILL.md` at the repository root.
- Keep visuals beside the relevant text, use the shared theme, and verify mobile
  layouts and light/dark modes. Text diagrams and semantic HTML figures work
  without adding a diagram renderer.
- Preserve evidence cutoffs, citations, limitations, and agent attribution.
- Research posts are non-draft unless the user explicitly requests a draft.
- Keep the homepage exhaustive: link every non-draft report, source note,
  experiment, and study page, not just room overviews.
- Keep private repository findings in the notes vault, not in this repository,
  including drafts. Publication and deployment are separate approval steps.
