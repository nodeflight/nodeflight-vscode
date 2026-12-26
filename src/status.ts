import { type Disposable, languages, StatusBarAlignment, ThemeColor, window } from "vscode";
import { documentSelector } from "./client.ts";
import { failureMessage, type ServerState } from "./server.ts";

function describe(state: ServerState): { icon: string; detail: string } {
  switch (state.kind) {
    case "starting":
      return { icon: "$(loading~spin)", detail: "Language server starting" };
    case "running":
      return { icon: "$(check)", detail: "Language server running" };
    case "stopped":
      return { icon: "$(circle-slash)", detail: "Language server stopped" };
    case "failed":
      return { icon: "$(error)", detail: failureMessage(state.failure) };
  }
}

/** Status bar item with the state of the server, visible while the active editor shows a document of the server. */
export class Status implements Disposable {
  readonly #item = window.createStatusBarItem("nodeflight.server", StatusBarAlignment.Right);
  readonly #subscription: Disposable;

  constructor(command: string, state: ServerState) {
    this.#item.name = "NodeFlight language server";
    this.#item.command = command;
    this.#subscription = window.onDidChangeActiveTextEditor(() => {
      this.#updateVisibility();
    });
    this.show(state);
    this.#updateVisibility();
  }

  show(state: ServerState): void {
    const { icon, detail } = describe(state);
    this.#item.text = `${icon} NodeFlight`;
    this.#item.tooltip = detail;
    this.#item.accessibilityInformation = { label: `NodeFlight: ${detail}` };
    this.#item.backgroundColor =
      state.kind === "failed" ? new ThemeColor("statusBarItem.errorBackground") : undefined;
  }

  dispose(): void {
    this.#subscription.dispose();
    this.#item.dispose();
  }

  #updateVisibility(): void {
    const document = window.activeTextEditor?.document;
    if (document !== undefined && languages.match(documentSelector, document) > 0) {
      this.#item.show();
    } else {
      this.#item.hide();
    }
  }
}
