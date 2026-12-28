import { spawn } from "node:child_process";
import { once } from "node:events";
import { dirname } from "node:path";
import type { Place } from "./place.ts";
import { findProgram } from "./program.ts";
import type { Invocation } from "./tasks.ts";

export const gui = { program: "nfgui", setting: "nodeflight.gui.path" } as const;

/** Builds the process of the graph editor for a project, given by its absolute path. */
export function guiInvocation(project: string, place: Place): Invocation {
  const { graph, instance, block } = place.kind === "graph" ? place : {};
  // A value that starts with `-` needs the form with `=`.
  const options = Object.entries({ graph, instance, block }).flatMap(([name, value]) =>
    value === undefined ? [] : [`--${name}=${value}`],
  );
  // `nfgui` reads an argument that starts with `-` as an option. An absolute path never does.
  return { cwd: dirname(project), args: [...options, project] };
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
