import { extname } from "node:path";
import { type TextEditor, Uri, window, workspace } from "vscode";
import { blockAt } from "./block.ts";
import { gui, guiInvocation, startGui } from "./gui.ts";
import { reportMissing } from "./notify.ts";
import { graphPlace, netlistPlace, type Place } from "./place.ts";
import { MissingProgram } from "./program.ts";
import { projectsAbove } from "./projects.ts";

const missingProject = "[gui error]: Missing project file";

/** Returns the project of a netlist or a graph. Returns `undefined` after an error message or a dismissed question. */
async function chooseProject(file: Uri): Promise<string | undefined> {
  let projects = await projectsAbove(file.fsPath, workspace.getWorkspaceFolder(file)?.uri.fsPath);
  if (projects.length === 0) {
    const found = await workspace.findFiles("**/*.nfproj");
    projects = found.filter((uri) => uri.scheme === "file").map((uri) => uri.fsPath);
  }
  if (projects.length === 0) {
    void window.showErrorMessage(missingProject);
  }
  if (projects.length <= 1) {
    return projects[0];
  }
  const items = projects
    .map((project) => ({ label: workspace.asRelativePath(Uri.file(project)), project }))
    .sort((a, b) => (a.label < b.label ? -1 : 1));
  return (await window.showQuickPick(items, { title: "NodeFlight project" }))?.project;
}

/**
 * Reads what a netlist or a graph names at the cursor of its editor. Returns the function that gives the place in a
 * project, or `undefined` for a file of another kind.
 */
function readPlace(file: string, editor: TextEditor | undefined): ((project: string) => Place) | undefined {
  const cursor = editor && {
    text: editor.document.getText(),
    line: editor.selection.active.line,
    offset: editor.document.offsetAt(editor.selection.active),
  };
  switch (extname(file)) {
    case ".nfnet": {
      const place: Place = cursor ? netlistPlace(cursor.text, cursor.line) : { kind: "project" };
      return () => place;
    }
    case ".nfgraph": {
      const block = cursor && blockAt(cursor.text, cursor.offset);
      return (project) => graphPlace(project, file, block);
    }
    default:
      return undefined;
  }
}

async function start(project: string, place: Place, configured: string): Promise<void> {
  try {
    await startGui(guiInvocation(project, place), configured, process.env.PATH ?? "");
  } catch (error) {
    if (error instanceof MissingProgram) {
      void reportMissing(`[gui error]: Missing ${gui.program} binary, set ${gui.setting}`, gui.setting);
      return;
    }
    const detail = error instanceof Error ? error.message : String(error);
    void window.showErrorMessage(`[gui error]: Cannot start ${gui.program}: ${detail}`);
  }
}

/**
 * Opens a project in the graph editor, at the cursor of a netlist or a graph. A menu passes its file, the command
 * palette passes none, which means the file of the active editor. The explorer also passes the list of the selected
 * files. The graph editor reads the saved files.
 */
export async function openInGui(resource?: Uri, selected?: unknown): Promise<void> {
  const active = window.activeTextEditor;
  const uri = resource ?? active?.document.uri;
  if (uri?.scheme !== "file") {
    void window.showErrorMessage(missingProject);
    return;
  }
  const configured = workspace.getConfiguration(undefined, workspace.getWorkspaceFolder(uri)).get(gui.setting, "");
  if (extname(uri.fsPath) === ".nfproj") {
    await start(uri.fsPath, { kind: "project" }, configured);
    return;
  }
  // The file of the explorer has no cursor, even when the active editor shows it.
  const isAtCursor = !Array.isArray(selected) && active?.document.uri.toString() === uri.toString();
  // The cursor can move during the question for the project.
  const placeIn = readPlace(uri.fsPath, isAtCursor ? active : undefined);
  if (placeIn === undefined) {
    void window.showErrorMessage(missingProject);
    return;
  }
  const project = await chooseProject(uri);
  if (project !== undefined) {
    await start(project, placeIn(project), configured);
  }
}
