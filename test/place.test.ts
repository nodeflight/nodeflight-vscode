import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { graphPlace, netlistPlace, type Place } from "../src/place.ts";
import { root } from "./grammar.ts";

const wholeProject: Place = { kind: "project" };
const examples = new URL("test/fixtures/examples/", root);

function fixture(name: string): string {
  return readFileSync(new URL(name, examples), "utf8");
}

/** Returns the place of the line of a netlist that starts with `start`. */
function placeAt(text: string, start: string): Place {
  const line = text.split("\n").findIndex((candidate) => candidate.startsWith(start));
  assert.notEqual(line, -1, start);
  return netlistPlace(text, line);
}

test("lines of a netlist", () => {
  const text = fixture("bench-lib/build/bench_lib.nfnet");
  const graph = "nf-wave/lowpass1.nfgraph";
  const err: Place = { kind: "graph", graph, instance: "lp", block: "err" };
  const lines = [`#@ origin ${graph} block=err`, "#@ feedback neg", "#@ rate pos", "mod lp/err"];
  for (const line of lines) {
    assert.deepEqual(placeAt(text, line), err, line);
  }
  assert.deepEqual(placeAt(text, "mod lp/rate"), { ...err, block: "rate" });
  assert.deepEqual(placeAt(text, "mod filt"), { kind: "graph", graph: "system.nfgraph", block: "filt" });
  for (const line of ["#@ origin bench.nfhw", "per bench_tim", "# Schedule fast", "sch fast", "begin", "end", ""]) {
    assert.deepEqual(placeAt(text, line), wholeProject, line);
  }
  assert.deepEqual(netlistPlace(text, 10000), wholeProject);
});

test("variables of a netlist name the graph", () => {
  const library = fixture("bench-lib/build/vars.nfnet");
  assert.deepEqual(placeAt(library, "var gen/amp"), {
    kind: "graph",
    graph: "nf-wave/sine_gen.nfgraph",
    instance: "gen",
  });
  assert.deepEqual(placeAt(fixture("bench/build/vars.nfnet"), "var tf_scale"), {
    kind: "graph",
    graph: "system.nfgraph",
  });
});

for (const name of [
  "bench-lib/build/bench_lib",
  "bench/build/bench",
  "servo-wave/build/sensors",
  "servo-wave/build/wave",
]) {
  test(`every annotation of ${name}.nfnet`, () => {
    const text = fixture(`${name}.nfnet`);
    let count = 0;
    for (const [index, line] of text.split("\n").entries()) {
      const [, graph, block, instance] =
        /^#@ origin (\S+) block=(\S+?)(?: instance=(\S+))?$/.exec(line) ?? [];
      if (graph !== undefined && block !== undefined) {
        count++;
        const expected = { kind: "graph", graph, block, ...(instance === undefined ? {} : { instance }) };
        assert.deepEqual(netlistPlace(text, index), expected, line);
      }
    }
    assert.notEqual(count, 0);
  });
}

test("groups of annotations", () => {
  const a: Place = { kind: "graph", graph: "s.nfgraph", block: "a" };
  const origin = "#@ origin s.nfgraph block=a";
  for (const [text, line, expected] of [
    [`${origin}\r\nmod a t`, 1, a],
    [`  #@  origin  s.nfgraph  block=a \n mod a t`, 1, a],
    [`#@ origin s.nfgraph block=b\n${origin}\nmod a t`, 2, a],
    [`${origin}\n\nmod a t`, 2, wholeProject],
    [`${origin}\n# text\nmod a t`, 2, wholeProject],
    [`${origin}\nsch a 1`, 1, wholeProject],
    [`${origin}\nmod a t\nmod b t`, 2, wholeProject],
    ["#@ rate in a.out s 1 t 1\nmod a t", 1, wholeProject],
    ["#@origin s.nfgraph block=a\nmod a t", 0, wholeProject],
  ] as const) {
    assert.deepEqual(netlistPlace(text, line), expected, text);
  }
});

test("malformed annotations open the project alone", () => {
  const long = "a".repeat(65);
  for (const words of [
    "",
    "s.nfgraph",
    "s.nfgraph a",
    "s.nfgraph block=",
    "s.nfgraph block=1a",
    "s.nfgraph block=true",
    "s.nfgraph block=a/b",
    `s.nfgraph block=${long}`,
    "s.nfgraph param=a-b",
    "s.nfgraph later=a",
    "s.nfgraph instance=i block=a",
    "s.nfgraph block=a instance=",
    "s.nfgraph block=a instance=i//j",
    `s.nfgraph block=a instance=${"a/".repeat(32)}a`,
    "s.nfgraph block=a instance=i more",
    "block=a instance=i",
    "/s.nfgraph block=a",
    "a//s.nfgraph block=a",
    "a/../s.nfgraph block=a",
    "./s.nfgraph block=a",
    'a"b.nfgraph block=a',
    `${"a".repeat(1025)} block=a`,
  ]) {
    assert.deepEqual(netlistPlace(`#@ origin ${words}`, 0), wholeProject, words);
  }
  assert.deepEqual(netlistPlace("#@ origin ../-l/s+1.nfgraph block=_a instance=i/j", 0), {
    kind: "graph",
    graph: "../-l/s+1.nfgraph",
    instance: "i/j",
    block: "_a",
  });
});

test("path of a graph in a project", () => {
  const { posix, win32 } = path;
  for (const [style, project, file, graph] of [
    [posix, "/p/a.nfproj", "/p/s.nfgraph", "s.nfgraph"],
    [posix, "/p/a.nfproj", "/p/lib/w/s.nfgraph", "lib/w/s.nfgraph"],
    [posix, "/p/q/a.nfproj", "/p/lib/s.nfgraph", "../lib/s.nfgraph"],
    [win32, "c:\\p\\q\\a.nfproj", "C:\\p\\lib\\s.nfgraph", "../lib/s.nfgraph"],
  ] as const) {
    assert.deepEqual(graphPlace(project, file, undefined, style), { kind: "graph", graph });
    assert.deepEqual(graphPlace(project, file, "lp", style), { kind: "graph", graph, block: "lp" });
    assert.deepEqual(graphPlace(project, file, "l p", style), { kind: "graph", graph });
  }
  for (const [style, project, file] of [
    [posix, "/p/a.nfproj", "/p/a b/s.nfgraph"],
    [posix, "/p/a.nfproj", "/p/a\\b.nfgraph"],
    [win32, "c:\\p\\a.nfproj", "d:\\p\\s.nfgraph"],
    [win32, "c:\\p\\a.nfproj", "\\\\server\\share\\s.nfgraph"],
  ] as const) {
    assert.deepEqual(graphPlace(project, file, "lp", style), wholeProject, file);
  }
});
