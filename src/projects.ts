import { readdir } from "node:fs/promises";
import { basename, dirname, extname, join, relative } from "node:path";
import { defaultOut } from "./tasks.ts";

/**
 * Finds the project files that a netlist or a graph can belong to: those in the nearest directory, from the one of
 * the file upwards, that has any. The search ends at `folder`, or at the root of the file system without one. A
 * netlist in the default output directory of one of several projects belongs to that project.
 */
export async function projectsAbove(file: string, folder: string | undefined): Promise<string[]> {
  const own = dirname(file);
  for (let directory = own; ; directory = dirname(directory)) {
    // A directory that cannot be read does not hide the projects above it.
    const entries = await readdir(directory, { withFileTypes: true }).catch(() => []);
    const names = entries
      .filter((entry) => !entry.isDirectory() && extname(entry.name) === ".nfproj")
      .map((entry) => entry.name)
      .sort();
    if (names.length > 0) {
      const isAboveOutput = extname(file) === ".nfnet" && join(directory, basename(own)) === own;
      const built = isAboveOutput ? names.find((name) => defaultOut(name, names) === basename(own)) : undefined;
      return (built === undefined ? names : [built]).map((name) => join(directory, name));
    }
    if ((folder !== undefined && relative(folder, directory) === "") || dirname(directory) === directory) {
      return [];
    }
  }
}
