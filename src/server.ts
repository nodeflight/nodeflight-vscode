import { MissingProgram } from "./program.ts";

/** Connected server process. */
export interface Session {
  /** Resolves when the connection ends, for any reason. */
  readonly ended: Promise<void>;
  /** Resolves when the process is gone. Never rejects. */
  stop(): Promise<void>;
}

/** Starts a server. Rejects, without leaving a process behind, if the start fails or `signal` aborts it. */
export type Launch = (signal: AbortSignal) => Promise<Session>;

export type Failure =
  | { readonly kind: "missing" }
  | { readonly kind: "start"; readonly detail: string }
  | { readonly kind: "crashes" };

export type ServerState =
  | { readonly kind: "stopped" }
  | { readonly kind: "starting"; readonly abort: AbortController }
  | { readonly kind: "running"; readonly session: Session }
  | { readonly kind: "failed"; readonly failure: Failure };

export const maxCrashes = 3;
export const crashWindow = 3 * 60_000;

export function failureMessage(failure: Failure): string {
  switch (failure.kind) {
    case "missing":
      return "[lsp error]: Missing nflsp binary, set nodeflight.server.path";
    case "start":
      return "[lsp error]: Cannot start nflsp";
    case "crashes":
      return "[lsp error]: Repeated crashes of nflsp, automatic restart disabled";
  }
}

function toFailure(error: unknown): Failure {
  if (error instanceof MissingProgram) {
    return { kind: "missing" };
  }
  return { kind: "start", detail: error instanceof Error ? error.message : String(error) };
}

/** Owns at most one server process and restarts it after a crash, up to `maxCrashes` times in `crashWindow`. */
export class Server {
  readonly #launch: Launch;
  readonly #onState: (state: ServerState) => void;
  readonly #now: () => number;
  #state: ServerState = { kind: "stopped" };
  #crashes: number[] = [];
  // Requests run one after the other. A request that a later one overtook does nothing.
  #queue: Promise<void> = Promise.resolve();
  #latest = 0;

  constructor(launch: Launch, onState: (state: ServerState) => void, now: () => number = Date.now) {
    this.#launch = launch;
    this.#onState = onState;
    this.#now = now;
  }

  get state(): ServerState {
    return this.#state;
  }

  /** Starts the server, after stopping a running one. Resolves when the start succeeded, failed or was overtaken. */
  restart(): Promise<void> {
    this.#crashes = [];
    return this.#request(() => this.#start());
  }

  stop(): Promise<void> {
    return this.#request(() => Promise.resolve());
  }

  #request(action: () => Promise<void>): Promise<void> {
    const request = ++this.#latest;
    // A server that never answers `initialize` would otherwise block the queue.
    if (this.#state.kind === "starting") {
      this.#state.abort.abort();
    }
    this.#queue = this.#queue.then(async () => {
      if (request !== this.#latest) {
        return;
      }
      if (this.#state.kind === "running") {
        const { session } = this.#state;
        this.#set({ kind: "stopped" });
        await session.stop();
      } else if (this.#state.kind === "failed") {
        this.#set({ kind: "stopped" });
      }
      if (request === this.#latest) {
        await action();
      }
    });
    return this.#queue;
  }

  async #start(): Promise<void> {
    const abort = new AbortController();
    this.#set({ kind: "starting", abort });
    let session: Session;
    try {
      session = await this.#launch(abort.signal);
    } catch (error) {
      this.#set(abort.signal.aborted ? { kind: "stopped" } : { kind: "failed", failure: toFailure(error) });
      return;
    }
    if (abort.signal.aborted) {
      this.#set({ kind: "stopped" });
      await session.stop();
      return;
    }
    this.#set({ kind: "running", session });
    void session.ended.then(() => this.#ended(session));
  }

  async #ended(session: Session): Promise<void> {
    if (this.#state.kind !== "running" || this.#state.session !== session) {
      return;
    }
    const now = this.#now();
    this.#crashes = [...this.#crashes.filter((time) => now - time < crashWindow), now];
    if (this.#crashes.length > maxCrashes) {
      this.#set({ kind: "failed", failure: { kind: "crashes" } });
      await session.stop();
      return;
    }
    // The state still holds the session, whose process may outlive its connection: the request stops it.
    await this.#request(() => this.#start());
  }

  #set(state: ServerState): void {
    this.#state = state;
    this.#onState(state);
  }
}
