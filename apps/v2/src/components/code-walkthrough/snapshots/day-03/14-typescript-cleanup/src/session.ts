export interface SessionOperations<Session> {
  readonly openSession: () => Promise<Session>;
  readonly importProduct: (
    session: Session,
    signal: AbortSignal,
  ) => Promise<void>;
  readonly closeSession: (session: Session) => Promise<void>;
}
