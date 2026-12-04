import type { UserRow } from "../lib/serializers";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** authenticate middleware to'ldiradi */
      auth?: { user: UserRow | null; expired: boolean };
    }
  }
}

export {};
