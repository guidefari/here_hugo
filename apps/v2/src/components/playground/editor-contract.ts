import type { Files } from "./edits";

export interface SourceLocation {
  readonly path: string;
  readonly line: number;
  readonly column: number;
}

export interface PlaygroundEditor {
  open(path: string, location?: SourceLocation): void;
  location(): SourceLocation | undefined;
  contents(): Files;
  replaceAll(files: Files): void;
  onNavigate(listener: (location: SourceLocation) => void): () => void;
  destroy(): void;
}
