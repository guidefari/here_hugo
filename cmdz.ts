import { Command } from 'cmdz'

export default [
  Command('Blog', { command: 'bun run dev', cwd: 'apps/v2' }),
  Command('Research and GPU lab', { command: 'bun run dev', cwd: 'apps/research' }),
]
