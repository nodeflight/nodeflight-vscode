import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join, relative } from "node:path";
import { after, test } from "node:test";
import { findProgram, MissingProgram } from "../src/program.ts";

const directory = mkdtempSync(join(tmpdir(), "nodeflight-vscode-"));
const suffix = process.platform === "win32" ? ".exe" : "";
const program = join(directory, `server${suffix}`);
writeFileSync(program, "");
chmodSync(program, 0o755);
mkdirSync(join(directory, "other"));
mkdirSync(join(directory, "other", `server${suffix}`));

after(() => {
  rmSync(directory, { recursive: true });
});

test("absolute path", async () => {
  assert.equal(await findProgram(program, ""), program);
});

test("name on the search path, past a directory of the same name", async () => {
  const searchPath = [join(directory, "missing"), join(directory, "other"), directory].join(delimiter);
  assert.equal(await findProgram("server", searchPath), program);
});

test("missing programs", async () => {
  await assert.rejects(findProgram(join(directory, "missing"), directory), MissingProgram);
  await assert.rejects(findProgram("missing", directory), MissingProgram);
  await assert.rejects(findProgram("server", ""), MissingProgram);
});

test("no search relative to the working directory", async () => {
  const path = relative(process.cwd(), directory);
  await assert.rejects(findProgram(join(path, "server"), directory), MissingProgram);
  await assert.rejects(findProgram("server", path), MissingProgram);
});

test("file that is not executable", { skip: process.platform === "win32" }, async () => {
  const text = join(directory, "text");
  writeFileSync(text, "", { mode: 0o644 });
  await assert.rejects(findProgram(text, ""), MissingProgram);
});
