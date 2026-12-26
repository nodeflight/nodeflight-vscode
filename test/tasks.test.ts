import assert from "node:assert/strict";
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { after, test } from "node:test";
import {
  absoluteLocation,
  defaultOut,
  invocation,
  Lines,
  parseTask,
  removeBuildOutput,
  run,
  tools,
} from "../src/tasks.ts";
import { contributes } from "./manifest.ts";

const directory = mkdtempSync(join(tmpdir(), "nodeflight-tasks-"));
after(() => {
  rmSync(directory, { recursive: true });
});

function files(name: string, ...names: string[]): string {
  const path = join(directory, name);
  mkdirSync(path);
  for (const file of names) {
    writeFileSync(join(path, file), "");
  }
  return path;
}

test("task definitions of package.json", () => {
  assert.deepEqual(
    contributes.taskDefinitions.map((definition) => [definition.type, definition.required, Object.keys(definition.properties)]),
    [
      [tools.build.type, ["project"], ["project", "out"]],
      [tools.check.type, ["project"], ["project"]],
    ],
  );
});

test("parsed definitions", () => {
  assert.deepEqual(parseTask("build", { type: "nfbuild", project: "a.nfproj" }), { kind: "build", project: "a.nfproj" });
  assert.deepEqual(parseTask("build", { project: "a.nfproj", out: "o" }), { kind: "build", project: "a.nfproj", out: "o" });
  assert.deepEqual(parseTask("check", { project: "a.nfproj", out: "o" }), { kind: "check", project: "a.nfproj" });
  for (const definition of [{}, { project: "" }, { project: 1 }, { project: "a.nfproj", out: "" }, { project: "a", out: 1 }]) {
    assert.equal(parseTask("build", definition), undefined, JSON.stringify(definition));
  }
});

test("default output directory", () => {
  assert.equal(defaultOut("/w/bench.nfproj", ["bench.nfproj", "system.nfgraph"]), "build");
  assert.equal(defaultOut("/w/bench.nfproj", ["bench.nfproj", "other.nfproj"]), "build-bench");
});

test("process of a build", async () => {
  const folder = files("workspace");
  const project = files("workspace/sub dir", "-a.nfproj");
  assert.deepEqual(await invocation({ kind: "build", project: "sub dir/-a.nfproj" }, folder), {
    cwd: project,
    args: ["--out", "build", "--", "-a.nfproj"],
    clean: join(project, "build"),
  });
  assert.deepEqual(await invocation({ kind: "build", project: "sub dir/-a.nfproj", out: "../o" }, folder), {
    cwd: project,
    args: ["--out", "../o", "--", "-a.nfproj"],
    clean: join(folder, "o"),
  });
});

test("process of a check", async () => {
  const project = resolve(directory, "p", "a.nfproj");
  assert.deepEqual(await invocation({ kind: "check", project }, undefined), {
    cwd: resolve(directory, "p"),
    args: ["check", "--", "a.nfproj"],
  });
  assert.equal(await invocation({ kind: "check", project: "a.nfproj" }, undefined), undefined);
});

test("removes the output of an earlier build only", async () => {
  const output = files("output", "main.nfman", "main.nfnet", "vars.nfnet");
  await removeBuildOutput(output);
  assert.deepEqual(readdirSync(output), []);

  const others = [
    files("no-manifest", "main.nfnet"),
    files("other-file", "main.nfman", "notes.txt"),
    files("project", "main.nfman", "a.nfproj"),
  ];
  const nested = files("nested", "main.nfman");
  mkdirSync(join(nested, "x.nfnet"));
  for (const path of [...others, nested]) {
    const before = readdirSync(path);
    await removeBuildOutput(path);
    assert.deepEqual(readdirSync(path), before, path);
  }
  await removeBuildOutput(join(directory, "missing"));
  assert.ok(!existsSync(join(directory, "missing")));
});

test("absolute location of a diagnostic", () => {
  const pattern = new RegExp(contributes.problemPatterns[0]?.regexp ?? "");
  const rest = ":1:2: error: [io error]: Cannot read x";
  const base = resolve(directory);
  assert.equal(absoluteLocation(`g/a.nfgraph${rest}`, pattern, base), `${join(base, "g/a.nfgraph")}${rest}`);
  assert.equal(absoluteLocation(`${base}${rest}`, pattern, "/other"), `${base}${rest}`);
  assert.equal(absoluteLocation("[usage error]: x", pattern, base), "[usage error]: x");
});

test("lines across chunks", () => {
  const found: string[] = [];
  const lines = new Lines((line) => found.push(line));
  const bytes = Buffer.from("aä\r\nb\n\nc");
  for (const byte of bytes) {
    lines.push(Buffer.from([byte]));
  }
  lines.end();
  assert.deepEqual(found, ["aä", "b", "", "c"]);
});

test("runs a program without a shell", { skip: process.platform === "win32" }, async () => {
  const program = join(directory, "tool");
  writeFileSync(program, '#!/bin/sh\nprintf "%s\\n" "$PWD" "$1"\necho err >&2\nexit 3\n');
  chmodSync(program, 0o755);
  const found: string[] = [];
  const argument = "a b;$HOME";
  const code = await run(program, { cwd: directory, args: [argument] }, (line) => found.push(line), new AbortController().signal);
  assert.equal(code, 3);
  assert.deepEqual(found.sort(), [directory, argument, "err"].sort());
});

test("program that the system cannot execute, and abort", async () => {
  const invocation = { cwd: directory, args: ["-e", "setTimeout(() => {}, 60000)"] };
  await assert.rejects(run(join(directory, "missing"), invocation, () => undefined, new AbortController().signal));
  const abort = new AbortController();
  const running = run(process.execPath, invocation, () => undefined, abort.signal);
  abort.abort();
  assert.equal(await running, undefined);
});
