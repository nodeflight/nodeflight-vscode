import { constants } from "node:fs";
import { access, stat } from "node:fs/promises";
import { delimiter, extname, isAbsolute, join } from "node:path";

export class MissingProgram extends Error {}

async function isExecutable(path: string): Promise<boolean> {
  try {
    await access(path, constants.X_OK);
    return (await stat(path)).isFile();
  } catch {
    return false;
  }
}

/**
 * Finds the file of a program, given as an absolute path or as a name on `searchPath`.
 *
 * `spawn` is not left to search by itself: on Windows it looks in the working directory first, which is a
 * workspace folder and may hold an untrusted file of the same name. Relative paths and relative entries of
 * `searchPath` are ignored for the same reason.
 */
export async function findProgram(program: string, searchPath: string): Promise<string> {
  const file = process.platform === "win32" && extname(program) === "" ? `${program}.exe` : program;
  const isName = !/[/\\]/.test(program);
  const directories = isName ? searchPath.split(delimiter).filter((directory) => isAbsolute(directory)) : [];
  const candidates = isAbsolute(file) ? [file] : directories.map((directory) => join(directory, file));
  for (const candidate of candidates) {
    if (await isExecutable(candidate)) {
      return candidate;
    }
  }
  throw new MissingProgram(`Missing program \`${program}\``);
}
