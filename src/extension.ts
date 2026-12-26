import { commands, type ExtensionContext, type LogOutputChannel, window, workspace } from "vscode";
import { launch } from "./client.ts";
import { type Failure, failureMessage, Server } from "./server.ts";
import { Status } from "./status.ts";

let server: Server | undefined;

async function report(failure: Failure, output: LogOutputChannel): Promise<void> {
  if (failure.kind === "start") {
    output.error(failure.detail);
  }
  const openSetting = "Open Setting";
  const showOutput = "Show Output";
  const choice = await window.showErrorMessage(
    failureMessage(failure),
    failure.kind === "missing" ? openSetting : showOutput,
  );
  if (choice === openSetting) {
    await commands.executeCommand("workbench.action.openSettings", "nodeflight.server.path");
  } else if (choice === showOutput) {
    output.show();
  }
}

async function showMenu(running: Server, output: LogOutputChannel): Promise<void> {
  const restart = "Restart language server";
  const showOutput = "Show output";
  const choice = await window.showQuickPick([restart, showOutput], { title: "NodeFlight" });
  if (choice === restart) {
    await running.restart();
  } else if (choice === showOutput) {
    output.show();
  }
}

export function activate(context: ExtensionContext): void {
  const output = window.createOutputChannel("NodeFlight", { log: true });
  const status = new Status("nodeflight.showServerMenu", { kind: "stopped" });
  const started = new Server(
    (signal) => launch(output, signal),
    (state) => {
      status.show(state);
      if (state.kind === "failed") {
        void report(state.failure, output);
      }
    },
  );
  server = started;
  context.subscriptions.push(
    output,
    status,
    commands.registerCommand("nodeflight.restartServer", () => started.restart()),
    commands.registerCommand("nodeflight.showServerMenu", () => showMenu(started, output)),
    // Granting trust to the workspace also arrives here, if the workspace sets one of these.
    workspace.onDidChangeConfiguration((event) => {
      if (event.affectsConfiguration("nodeflight.server")) {
        void started.restart();
      }
    }),
  );
  void started.restart();
}

export async function deactivate(): Promise<void> {
  await server?.stop();
}
