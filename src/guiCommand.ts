import { type Uri, window, workspace } from "vscode";
import { gui, guiInvocation, startGui } from "./gui.ts";
import { reportMissing } from "./notify.ts";
import { MissingProgram } from "./program.ts";

/**
 * Opens a project in the graph editor. A menu passes its file, the command palette passes none, which means the file
 * of the active editor. The editor reads the saved files.
 */
export async function openInGui(resource?: Uri): Promise<void> {
  const uri = resource ?? window.activeTextEditor?.document.uri;
  const invocation = uri?.scheme === "file" ? guiInvocation(uri.fsPath) : undefined;
  if (uri === undefined || invocation === undefined) {
    void window.showErrorMessage("[gui error]: Missing project file");
    return;
  }
  const folder = workspace.getWorkspaceFolder(uri);
  const configured = workspace.getConfiguration(undefined, folder).get<string>(gui.setting, "");
  try {
    await startGui(invocation, configured, process.env.PATH ?? "");
  } catch (error) {
    if (error instanceof MissingProgram) {
      void reportMissing(`[gui error]: Missing ${gui.program} binary, set ${gui.setting}`, gui.setting);
      return;
    }
    const detail = error instanceof Error ? error.message : String(error);
    void window.showErrorMessage(`[gui error]: Cannot start ${gui.program}: ${detail}`);
  }
}
