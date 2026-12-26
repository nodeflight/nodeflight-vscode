import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { root } from "./grammar.ts";
import { contributes } from "./manifest.ts";

const [pattern] = contributes.problemPatterns;
assert.ok(pattern);
const regexp = new RegExp(pattern.regexp);

function output(name: string): string[] {
  return readFileSync(new URL(`test/fixtures-output/${name}.txt`, root), "utf8").split("\n").filter(Boolean);
}

function match(line: string) {
  const groups = regexp.exec(line);
  return (
    groups && {
      file: groups[pattern?.file ?? 0],
      line: Number(groups[pattern?.line ?? 0]),
      column: Number(groups[pattern?.column ?? 0]),
      severity: groups[pattern?.severity ?? 0],
      code: groups[pattern?.code ?? 0],
      message: groups[pattern?.message ?? 0],
    }
  );
}

test("the matcher uses the pattern", () => {
  assert.deepEqual(
    contributes.problemMatchers.map((matcher) => [matcher.name, matcher.pattern]),
    [[pattern.name, `$${pattern.name}`]],
  );
});

test("every diagnostic of the tools", () => {
  for (const name of ["check-warnings", "check-errors", "check-netlist", "unreadable"]) {
    const lines = output(name);
    assert.ok(lines.length > 0, name);
    for (const line of lines) {
      assert.ok(match(line), line);
    }
  }
});

test("groups", () => {
  assert.deepEqual(match(output("check-warnings")[0] ?? ""), {
    file: "system.nfgraph",
    line: 36,
    column: 5,
    severity: "warning",
    code: "rate warning",
    message: "filt.in reads lp.out at 100 Hz from 1000 Hz without low-pass",
  });
  assert.equal(match(output("check-netlist")[0] ?? "")?.file, "card/ext/nf/main.nfnet");
});

test("Windows paths with a drive letter", () => {
  for (const path of ["C:\\work\\my bench\\system.nfgraph", "c:/work/bench/system.nfgraph"]) {
    const found = match(`${path}:36:5: error: [io error]: Cannot read C:\\x: 1:2: denied`);
    assert.equal(found?.file, path);
    assert.equal(found.line, 36);
    assert.equal(found.message, "Cannot read C:\\x: 1:2: denied");
  }
});

test("lines without a position", () => {
  const programErrors = [
    ...output("output-not-empty"),
    ...output("usage"),
    ...output("cannot-write").filter((line) => line.startsWith("[")),
  ];
  assert.equal(programErrors.length, 4);
  for (const line of [
    ...programErrors,
    "> /usr/bin/nfutil check -- bench.nfproj",
    "[task error]: Missing nfbuild binary, set nodeflight.build.path",
    "system.nfgraph:36: error: [schema error]: Unknown node x",
    "system.nfgraph:36:5: note: [schema error]: Unknown node x",
    "system.nfgraph:36:5: error: Unknown node x",
  ]) {
    assert.equal(match(line), null, line);
  }
});
