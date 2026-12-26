import { type ChildProcessWithoutNullStreams, spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { type LogOutputChannel, workspace } from "vscode";
import {
  CloseAction,
  type DocumentSelector,
  ErrorAction,
  LanguageClient,
  type LanguageClientOptions,
  State,
} from "vscode-languageclient/node";
import { findProgram } from "./program.ts";
import type { Session } from "./server.ts";

export const documentSelector = [
  { scheme: "file", language: "nodeflight-kdl" },
  { scheme: "file", language: "nodeflight-netlist" },
] satisfies DocumentSelector;

// VS Code ends the extension host 5 s after it closes, so both together stay below that.
const shutdownTimeout = 2000;
const exitTimeout = 1000;

class Client extends LanguageClient {
  // The library forces a notification for each failure of the connection. `Server` reports these once, so they
  // only go to the output channel.
  override error(message: string, data?: unknown, showNotification?: boolean | "force"): void {
    super.error(message, data, showNotification === "force" ? false : showNotification);
  }
}

function clientOptions(output: LogOutputChannel): LanguageClientOptions {
  return {
    documentSelector,
    outputChannel: output,
    // `nflsp` reads its settings again only after this notification.
    // eslint-disable-next-line @typescript-eslint/no-deprecated
    synchronize: { configurationSection: ["nodeflight.catalog", "nodeflight.target"] },
    // Without a handler, the library shows a notification of its own.
    initializationFailedHandler: () => false,
    errorHandler: {
      error: (_error, _message, count) => ({
        action: count !== undefined && count <= 3 ? ErrorAction.Continue : ErrorAction.Shutdown,
        handled: true,
      }),
      closed: () => ({ action: CloseAction.DoNotRestart, message: "Connection to nflsp closed", handled: true }),
    },
  };
}

async function endProcess(server: ChildProcessWithoutNullStreams): Promise<void> {
  const isRunning = () => server.exitCode === null && server.signalCode === null;
  if (isRunning()) {
    await Promise.race([once(server, "exit"), delay(exitTimeout)]);
  }
  if (isRunning()) {
    server.kill("SIGKILL");
  }
}

/** Starts `nflsp` as the settings say and connects it to the documents of both languages. */
export async function launch(output: LogOutputChannel, signal: AbortSignal): Promise<Session> {
  const settings = workspace.getConfiguration("nodeflight.server");
  const program = await findProgram(settings.get<string>("path", "") || "nflsp", process.env.PATH ?? "");
  signal.throwIfAborted();
  const args = settings.get<string[]>("args", []);
  output.info(`Starting ${[program, ...args].join(" ")}`);

  const cwd = workspace.workspaceFolders?.find((folder) => folder.uri.scheme === "file")?.uri.fsPath;
  const server = spawn(program, args, cwd === undefined ? {} : { cwd });
  const kill = () => server.kill("SIGKILL");
  // Rejects on the event `error`, which reports a program that the system cannot execute.
  await once(server, "spawn");
  server.on("error", (error) => {
    output.error(error);
  });
  server.on("exit", (code, exitSignal) => {
    output.info(`nflsp exited with ${exitSignal ?? `code ${String(code)}`}`);
  });

  const client = new Client(
    "nodeflight",
    "NodeFlight",
    () => Promise.resolve({ process: server, detached: false }),
    clientOptions(output),
  );
  const ended = new Promise<void>((resolve) => {
    client.onDidChangeState(({ newState }) => {
      if (newState === State.Stopped) {
        resolve();
      }
    });
  });

  signal.addEventListener("abort", kill);
  if (signal.aborted) {
    kill();
  }
  try {
    await client.start();
  } catch (error) {
    kill();
    throw error;
  } finally {
    signal.removeEventListener("abort", kill);
  }

  return {
    ended,
    async stop() {
      try {
        await client.stop(shutdownTimeout);
      } catch (error) {
        output.warn(`Cannot shut down nflsp: ${String(error)}`);
      }
      await endProcess(server);
    },
  };
}
