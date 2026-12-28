import { spawn } from "node:child_process";
import { once } from "node:events";
import { dirname, extname } from "node:path";
import { findProgram } from "./program.ts";
import type { Invocation } from "./tasks.ts";

export const gui = { program: "nfgui", setting: "nodeflight.gui.path" } as const;

/**
 * Builds the process of the graph editor for a file, given by its absolute path. Returns `undefined` for a file that
 * is no project: `nfgui` opens projects only.
 */
export function guiInvocation(file: string): Invocation | undefined {
  // `nfgui` reads `--` as an unknown option. An absolute path never starts with `-`.
  return extname(file) === ".nfproj" ? { cwd: dirname(file), args: [file] } : undefined;
}

/**
 * Starts the graph editor without a shell, detached from the extension host, so that it outlives VS Code. `configured`
 * is the value of the setting. Resolves once the process runs, and does not wait for its end.
 */
export async function startGui(invocation: Invocation, configured: string, searchPath: string): Promise<void> {
  const program = await findProgram(configured || gui.program, searchPath);
  const child = spawn(program, invocation.args, { cwd: invocation.cwd, detached: true, stdio: "ignore" });
  // Rejects on the event `error`, which reports a program that the system cannot execute.
  await once(child, "spawn");
  child.unref();
}
