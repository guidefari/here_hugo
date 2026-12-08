import type { Files } from "./edits";

export interface SourceLocation {
  readonly path: string;
  readonly line: number;
  readonly column: number;
}

export interface PlaygroundEditor {
  readonly ready: Promise<void>;
  open(path: string, location?: SourceLocation): boolean;
  location(): SourceLocation | undefined;
  focus(): void;
  contents(): Files;
  replaceAll(files: Files): void;
  onNavigate(listener: (location: SourceLocation) => void): () => void;
  onCursor(listener: (location: SourceLocation) => void): () => void;
  destroy(): void;
}
