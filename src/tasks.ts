import { spawn } from "node:child_process";
import { readdir, unlink } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, resolve } from "node:path";
import { StringDecoder } from "node:string_decoder";

/** Run of a tool on a project. `project` and `out` hold the text of the task definition. */
export type ToolTask =
  | { readonly kind: "build"; readonly project: string; readonly out?: string }
  | { readonly kind: "check"; readonly project: string };

export type ToolKind = ToolTask["kind"];

export const tools = {
  build: { type: "nfbuild", program: "nfbuild", setting: "nodeflight.build.path" },
  check: { type: "nfcheck", program: "nfutil", setting: "nodeflight.util.path" },
} as const satisfies Record<ToolKind, { type: string; program: string; setting: string }>;

export const manifestName = "main.nfman";

/** Reads a task definition. Returns `undefined` without a project, or with an `out` that is no path. */
export function parseTask(kind: ToolKind, definition: Readonly<Record<string, unknown>>): ToolTask | undefined {
  const { project, out } = definition;
  if (typeof project !== "string" || project === "") {
    return undefined;
  }
  if (kind === "check" || out === undefined) {
    return { kind, project };
  }
  return typeof out === "string" && out !== "" ? { kind, project, out } : undefined;
}

/**
 * Returns the output directory of a project without `out`, relative to the directory of the project. Projects that
 * share a directory get separate ones, so that a build never replaces the output of another project.
 */
export function defaultOut(project: string, filesBesideProject: readonly string[]): string {
  const name = basename(project);
  const shared = filesBesideProject.some((file) => file !== name && extname(file) === ".nfproj");
  return shared ? `build-${basename(name, ".nfproj")}` : "build";
}

/** Entry of a directory, as `readdir` returns it. */
export interface Entry {
  readonly name: string;
  isFile(): boolean;
}

/** Whether a directory holds the output of `nfbuild` and nothing else. */
export function isBuildOutput(entries: readonly Entry[]): boolean {
  return (
    entries.some((entry) => entry.name === manifestName) &&
    entries.every((entry) => entry.isFile() && (entry.name === manifestName || entry.name.endsWith(".nfnet")))
  );
}

/**
 * Removes the files of an earlier build, since `nfbuild` writes into a missing or empty directory only. Leaves every
 * other directory as it is, for `nfbuild` to report it.
 */
export async function removeBuildOutput(directory: string): Promise<void> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return;
  }
  if (!isBuildOutput(entries)) {
    return;
  }
  // The manifest goes last, so that an interrupted removal stays recognizable.
  const names = entries.map((entry) => entry.name).filter((name) => name !== manifestName);
  for (const name of [...names, manifestName]) {
    await unlink(join(directory, name));
  }
}

/** Process of a task: arguments of the program and its working directory. */
export interface Invocation {
  readonly cwd: string;
  readonly args: readonly string[];
  /** Directory that has to be free of an earlier build before the program starts. */
  readonly clean?: string;
}

/**
 * Builds the process of a task. Relative `project` paths count from `folder`, relative `out` paths from the directory
 * of the project.
 */
export async function invocation(task: ToolTask, folder: string | undefined): Promise<Invocation | undefined> {
  if (folder === undefined && !isAbsolute(task.project)) {
    return undefined;
  }
  const project = resolve(folder ?? "", task.project);
  const cwd = dirname(project);
  // `--` keeps a file name that starts with `-` from being read as an option.
  const file = ["--", basename(project)];
  if (task.kind === "check") {
    return { cwd, args: ["check", ...file] };
  }
  const out = task.out ?? defaultOut(project, await readdir(cwd).catch(() => []));
  return { cwd, args: ["--out", out, ...file], clean: resolve(cwd, out) };
}

/**
 * Makes the path of a diagnostic absolute. The tools print paths relative to the directory of the project, which a
 * problem matcher of `package.json` cannot know. `pattern` is the one of that matcher, with the path as first group.
 */
export function absoluteLocation(line: string, pattern: RegExp, directory: string): string {
  const path = pattern.exec(line)?.[1];
  return path === undefined || isAbsolute(path) ? line : join(directory, path) + line.slice(path.length);
}

/** Splits a stream of bytes into lines, without their line ends. */
export class Lines {
  readonly #decoder = new StringDecoder("utf8");
  readonly #onLine: (line: string) => void;
  #rest = "";

  constructor(onLine: (line: string) => void) {
    this.#onLine = onLine;
  }

  push(chunk: Buffer): void {
    const lines = (this.#rest + this.#decoder.write(chunk)).split("\n");
    this.#rest = lines.pop() ?? "";
    for (const line of lines) {
      this.#onLine(line.replace(/\r$/, ""));
    }
  }

  end(): void {
    const rest = this.#rest + this.#decoder.end();
    this.#rest = "";
    if (rest !== "") {
      this.#onLine(rest);
    }
  }
}

/**
 * Runs a program without a shell and reports each line of stdout and stderr. Resolves with the exit code, or with
 * `undefined` if a signal ended the process. Rejects if the system cannot execute the program.
 */
export function run(
  program: string,
  { cwd, args }: Invocation,
  onLine: (line: string) => void,
  signal: AbortSignal,
): Promise<number | undefined> {
  return new Promise((done, fail) => {
    const child = spawn(program, args, { cwd, signal, killSignal: "SIGKILL", stdio: ["ignore", "pipe", "pipe"] });
    const streams = [child.stdout, child.stderr].map((stream) => {
      const lines = new Lines(onLine);
      stream.on("data", (chunk: Buffer) => {
        lines.push(chunk);
      });
      return lines;
    });
    child.on("error", (error) => {
      if (!signal.aborted) {
        fail(error);
      }
    });
    child.on("close", (code) => {
      for (const lines of streams) {
        lines.end();
      }
      done(code ?? undefined);
    });
  });
}
