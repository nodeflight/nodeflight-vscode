import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { gui, guiInvocation, startGui } from "../src/gui.ts";
import { MissingProgram } from "../src/program.ts";
import { contributes } from "./manifest.ts";

const directory = mkdtempSync(join(tmpdir(), "nodeflight-gui-"));
after(() => {
  rmSync(directory, { recursive: true });
});

/** Returns the content of a file once it ends with a line that says `done`. */
async function written(path: string): Promise<string[]> {
  for (let attempt = 0; attempt < 500; attempt++) {
    let lines: string[] = [];
    try {
      lines = readFileSync(path, "utf8").split("\n");
    } catch {
      // Not there yet.
    }
    if (lines.at(-2) === "done") {
      return lines.slice(0, -2);
    }
    await delay(10);
  }
  assert.fail(`Missing output ${path}`);
}

test("command and setting of package.json", () => {
  const command = "nodeflight.openInGui";
  assert.deepEqual(
    contributes.commands.find((candidate) => candidate.command === command),
    { command, category: "NodeFlight", title: "Open in NodeFlight GUI" },
  );
  const when = "resourceScheme == file && resourceExtname == .nfproj";
  for (const menu of ["commandPalette", "editor/context", "explorer/context"]) {
    assert.equal(contributes.menus[menu]?.find((item) => item.command === command)?.when, when, menu);
  }
  assert.equal(contributes.configuration.properties[gui.setting]?.default, "");
});

test("argument list of the graph editor", () => {
  const project = resolve(directory, "a b", "-a.nfproj");
  assert.deepEqual(guiInvocation(project), { cwd: resolve(directory, "a b"), args: [project] });
  for (const file of ["system.nfgraph", "main.nfnet", "nfproj", "a.nfproj.bak"]) {
    assert.equal(guiInvocation(resolve(directory, file)), undefined, file);
  }
});

test("starts the program of the setting, else of the search path", { skip: process.platform === "win32" }, async () => {
  const project = join(directory, "a b;$HOME.nfproj");
  const invocation = guiInvocation(project);
  assert.ok(invocation);
  const bin = join(directory, "bin");
  mkdirSync(bin);
  // Each stand-in records its name, working directory and arguments.
  for (const name of ["nfgui", "other"]) {
    const output = join(directory, `${name}.txt`);
    writeFileSync(join(bin, name), `#!/bin/sh\nprintf "%s\\n" "$PWD" "$#" "$@" done > '${output}'\n`);
    chmodSync(join(bin, name), 0o755);
  }

  await startGui(invocation, "", bin);
  assert.deepEqual(await written(join(directory, "nfgui.txt")), [directory, "1", project]);

  await startGui(invocation, join(bin, "other"), "");
  assert.deepEqual(await written(join(directory, "other.txt")), [directory, "1", project]);
});

test("missing graph editor", async () => {
  const invocation = guiInvocation(join(directory, "a.nfproj"));
  assert.ok(invocation);
  await assert.rejects(startGui(invocation, "", join(directory, "empty")), MissingProgram);
  await assert.rejects(startGui(invocation, join(directory, "missing"), ""), MissingProgram);
});

test("program that the system cannot execute", { skip: process.platform === "win32" }, async () => {
  const program = join(directory, "broken");
  writeFileSync(program, "#!/missing/interpreter\n");
  chmodSync(program, 0o755);
  const invocation = guiInvocation(join(directory, "a.nfproj"));
  assert.ok(invocation);
  await assert.rejects(startGui(invocation, program, ""), (error) => !(error instanceof MissingProgram));
});
