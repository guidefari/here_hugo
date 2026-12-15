export interface ImportOptions {
  readonly concurrency: number;
  readonly signal: AbortSignal;
}

export type ImportProduct = (
  id: number,
  options: { readonly signal: AbortSignal },
) => Promise<void>;
