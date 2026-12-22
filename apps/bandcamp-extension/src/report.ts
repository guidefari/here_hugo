export const reportType = "listening-room:bandcamp";

export type Report = {
  readonly type: typeof reportType;
  readonly id: string;
  readonly trackId: string;
  readonly startedAt: number;
  readonly durationMs: number;
  readonly listenedMs: number;
  readonly playing: boolean;
};
