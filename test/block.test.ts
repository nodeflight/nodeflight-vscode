import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { blockAt } from "../src/block.ts";
import { root } from "./grammar.ts";

/** Returns the block at the mark `|`, which is not part of the text. */
function atMark(marked: string): string | undefined {
  const offset = marked.indexOf("|");
  assert.notEqual(offset, -1);
  return blockAt(marked.slice(0, offset) + marked.slice(offset + 1), offset);
}

test("every offset of the graphs of the fixtures", () => {
  const directory = new URL("test/fixtures/", root);
  const names = readdirSync(directory, { recursive: true, encoding: "utf8" });
  const graphs = names.filter((name) => name.endsWith(".nfgraph"));
  assert.notEqual(graphs.length, 0);
  for (const name of graphs) {
    const text = readFileSync(new URL(name.replaceAll("\\", "/"), directory), "utf8");
    // The canonical form has the first and the last line of a block without indentation.
    const expected = new Array<string | undefined>(text.length + 1).fill(undefined);
    for (const match of text.matchAll(/^block (\w+)[^\n]*\{\n(?: [^\n]*\n)*\}/gm)) {
      expected.fill(match[1], match.index, match.index + match[0].length + 1);
    }
    assert.ok(expected.some((block) => block !== undefined), name);
    for (const [offset, block] of expected.entries()) {
      assert.equal(blockAt(text, offset), block, `${name}: ${String(offset)}`);
    }
  }
});

test("extent of a block", () => {
  for (const [marked, expected] of [
    ["|block a module=m {\n}", "a"],
    ["block a module=m {\n}|", "a"],
    ["block a module=m {\n} |\n", undefined],
    ["block a module=m|\nblock b module=m", "a"],
    ["block a module=m\n|block b module=m", "b"],
    ["block a module=m\r\nblock b module=m {\r\n|}\r\n", "b"],
    ["block a { at 1 2; arg x=1 {|} }; block b", "a"],
    ['block "a" module=m { doc "} \\" // {|" }', "a"],
    ["block a { // }\n|}", "a"],
    ["label a {\n|}", undefined],
    ["note block {\n|}", undefined],
    ["// block a {|\n", undefined],
    ["|", undefined],
  ] as const) {
    assert.equal(atMark(marked), expected, marked);
  }
});

test("a block without a certain name or extent", () => {
  for (const marked of [
    "block|",
    "block module=m {|}",
    "block a {\n|\nblock b {\n}\n",
    "block a {\nblock b {\n|}\n}",
    'block a {\nnote "n" {\n|}\n}',
    "block a {\n|",
    "}\nblock a {|}",
    "{\nblock a {|}",
    '/* block a {|} */',
    'doc "open\nblock a {|}',
    'doc """\nblock a {|}\n"""',
    "/-block a {|}",
  ]) {
    assert.equal(atMark(marked), undefined, marked);
  }
  // An error behind the block leaves it certain.
  assert.equal(atMark('block a {|}\nblock b "'), "a");
});
