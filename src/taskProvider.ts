import {
  commands,
  CustomExecution,
  type Disposable,
  EventEmitter,
  type Pseudoterminal,
  RelativePattern,
  Task,
  type TaskDefinition,
  TaskGroup,
  type TaskProvider,
  tasks,
  TaskScope,
  window,
  workspace,
  type WorkspaceFolder,
} from "vscode";
import { findProgram, MissingProgram } from "./program.ts";
import {
  absoluteLocation,
  invocation,
  parseTask,
  removeBuildOutput,
  run,
  type ToolKind,
  tools,
  type ToolTask,
} from "./tasks.ts";

/** Name of the problem matcher in `package.json`. */
const matcher = "$nodeflight";

async function reportMissing(message: string, setting: string): Promise<void> {
  const openSetting = "Open Setting";
  if ((await window.showErrorMessage(message, openSetting)) === openSetting) {
    await commands.executeCommand("workbench.action.openSettings", setting);
  }
}

async function execute(
  task: ToolTask,
  folder: WorkspaceFolder | undefined,
  pattern: RegExp,
  write: (line: string) => void,
  signal: AbortSignal,
): Promise<number> {
  const { program: name, setting } = tools[task.kind];
  // VS Code runs no task in an untrusted workspace. This does not depend on it.
  if (!workspace.isTrusted) {
    write("[task error]: Untrusted workspace");
    return 1;
  }
  const invoked = await invocation(task, folder?.uri.fsPath);
  if (invoked === undefined) {
    write("[task error]: Relative project path without workspace folder");
    return 1;
  }
  let program: string;
  try {
    const configured = workspace.getConfiguration(undefined, folder).get<string>(setting, "");
    program = await findProgram(configured || name, process.env.PATH ?? "");
  } catch (error) {
    if (!(error instanceof MissingProgram)) {
      throw error;
    }
    const message = `[task error]: Missing ${name} binary, set ${setting}`;
    write(message);
    void reportMissing(message, setting);
    return 1;
  }
  if (invoked.clean !== undefined) {
    await removeBuildOutput(invoked.clean);
  }
  signal.throwIfAborted();
  write(`> ${[program, ...invoked.args].join(" ")}`);
  const code = await run(
    program,
    invoked,
    (line) => {
      write(absoluteLocation(line, pattern, invoked.cwd));
    },
    signal,
  );
  return code ?? 1;
}

function terminal(start: (write: (line: string) => void, signal: AbortSignal) => Promise<number>): Pseudoterminal {
  const output = new EventEmitter<string>();
  const closed = new EventEmitter<number>();
  const abort = new AbortController();
  const write = (line: string) => {
    output.fire(`${line}\r\n`);
  };
  return {
    onDidWrite: output.event,
    onDidClose: closed.event,
    open() {
      void start(write, abort.signal)
        .catch((error: unknown) => {
          if (!abort.signal.aborted) {
            write(`[task error]: Cannot run task: ${error instanceof Error ? error.message : String(error)}`);
          }
          return 1;
        })
        .then((code) => {
          closed.fire(code);
        });
    },
    close() {
      abort.abort();
    },
  };
}

function createTask(
  kind: ToolKind,
  definition: TaskDefinition,
  scope: WorkspaceFolder | TaskScope,
  name: string,
  pattern: RegExp,
): Task | undefined {
  if (parseTask(kind, definition) === undefined) {
    return undefined;
  }
  const folder = typeof scope === "object" ? scope : undefined;
  const execution = new CustomExecution((resolved) =>
    // `resolved` has the variables of tasks.json replaced.
    Promise.resolve(
      terminal((write, signal) => {
        const task = parseTask(kind, resolved);
        if (task === undefined) {
          write("[task error]: Invalid task definition");
          return Promise.resolve(1);
        }
        return execute(task, folder, pattern, write, signal);
      }),
    ),
  );
  const task = new Task(definition, scope, name, "NodeFlight", execution, matcher);
  task.group = kind === "build" ? TaskGroup.Build : TaskGroup.Test;
  return task;
}

/** Offers one task per project file of the workspace, and resolves the tasks of tasks.json. */
function provider(kind: ToolKind, pattern: RegExp): TaskProvider {
  return {
    async provideTasks() {
      if (!workspace.isTrusted) {
        return [];
      }
      const folders = (workspace.workspaceFolders ?? []).filter((folder) => folder.uri.scheme === "file");
      const found = await Promise.all(
        folders.map(async (folder) => {
          const projects = await workspace.findFiles(new RelativePattern(folder, "**/*.nfproj"));
          return projects
            .map((uri) => workspace.asRelativePath(uri, false))
            .sort()
            .map((project) => {
              const definition = { type: tools[kind].type, project };
              return createTask(kind, definition, folder, `${kind} ${project}`, pattern);
            });
        }),
      );
      return found.flat().filter((task) => task !== undefined);
    },
    resolveTask(task) {
      const scope = task.scope ?? TaskScope.Workspace;
      return createTask(kind, task.definition, scope, task.name, pattern);
    },
  };
}

/** Registers the providers of both task types. `pattern` is the one of the problem matcher. */
export function registerTasks(pattern: RegExp): Disposable[] {
  return (["build", "check"] as const).map((kind) => tasks.registerTaskProvider(tools[kind].type, provider(kind, pattern)));
}
