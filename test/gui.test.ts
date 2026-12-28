import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { gui, guiInvocation, startGui } from "../src/gui.ts";
import { MissingProgram } from "../src/program.ts";
import { contributes, languages } from "./manifest.ts";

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
  const suffixes = languages.flatMap((language) => language.extensions);
  for (const [menu, expected] of [
    ["commandPalette", [".nfproj", ".nfgraph", ".nfnet"]],
    ["editor/context", [".nfproj", ".nfgraph", ".nfnet"]],
    // A netlist without a cursor names no graph.
    ["explorer/context", [".nfproj", ".nfgraph"]],
  ] as const) {
    const when = contributes.menus[menu]?.find((item) => item.command === command)?.when ?? "";
    const pattern = /^resourceScheme == file && resourceExtname =~ \/(.*)\/$/.exec(when)?.[1];
    assert.ok(pattern, menu);
    assert.deepEqual(suffixes.filter((suffix) => new RegExp(pattern).test(suffix)), expected, menu);
  }
  assert.equal(contributes.configuration.properties[gui.setting]?.default, "");
});

test("argument list of the graph editor", () => {
  const project = resolve(directory, "a b", "-a.nfproj");
  const cwd = resolve(directory, "a b");
  assert.deepEqual(guiInvocation(project, { kind: "project" }), { cwd, args: [project] });
  const graph = "-lib/a.nfgraph";
  assert.deepEqual(guiInvocation(project, { kind: "graph", graph }), { cwd, args: [`--graph=${graph}`, project] });
  assert.deepEqual(guiInvocation(project, { kind: "graph", graph, instance: "m/lp", block: "err" }), {
    cwd,
    args: [`--graph=${graph}`, "--instance=m/lp", "--block=err", project],
  });
});

test("starts the program of the setting, else of the search path", { skip: process.platform === "win32" }, async () => {
  const project = join(directory, "a b;$HOME.nfproj");
  const invocation = guiInvocation(project, { kind: "graph", graph: "a.nfgraph" });
  const bin = join(directory, "bin");
  mkdirSync(bin);
  // Each stand-in records its name, working directory and arguments.
  for (const name of ["nfgui", "other"]) {
    const output = join(directory, `${name}.txt`);
    writeFileSync(join(bin, name), `#!/bin/sh\nprintf "%s\\n" "$PWD" "$#" "$@" done > '${output}'\n`);
    chmodSync(join(bin, name), 0o755);
  }

  await startGui(invocation, "", bin);
  assert.deepEqual(await written(join(directory, "nfgui.txt")), [directory, "2", "--graph=a.nfgraph", project]);

  await startGui(invocation, join(bin, "other"), "");
  assert.deepEqual(await written(join(directory, "other.txt")), [directory, "2", "--graph=a.nfgraph", project]);
});

test("missing graph editor", async () => {
  const invocation = guiInvocation(join(directory, "a.nfproj"), { kind: "project" });
  await assert.rejects(startGui(invocation, "", join(directory, "empty")), MissingProgram);
  await assert.rejects(startGui(invocation, join(directory, "missing"), ""), MissingProgram);
});

test("program that the system cannot execute", { skip: process.platform === "win32" }, async () => {
  const program = join(directory, "broken");
  writeFileSync(program, "#!/missing/interpreter\n");
  chmodSync(program, 0o755);
  const invocation = guiInvocation(join(directory, "a.nfproj"), { kind: "project" });
  await assert.rejects(startGui(invocation, program, ""), (error) => !(error instanceof MissingProgram));
});
