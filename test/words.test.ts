import assert from "node:assert/strict";
import { test } from "node:test";
import { readJson } from "./grammar.ts";

const cases: [configuration: string, text: string, words: string[]][] = [
  ["kdl", "at gen/ph.out nucleo-f746zg -9.80665", ["at", "gen/ph.out", "nucleo-f746zg", "-9.80665"]],
  ["kdl", 'input from="gen/ph.out" {a(b)[c];#d\\e}', ["input", "from", "gen/ph.out", "a", "b", "c", "d", "e"]],
  ["netlist", "gen/ph.out 6.2831855 -3.1415927 pin_d08 /int/defaults.nfnet", [
    "gen/ph.out", "6.2831855", "-3.1415927", "pin_d08", "/int/defaults.nfnet",
  ]],
  ["netlist", '#@ block=ph @gen/omega "a b"', ["block", "ph", "gen/omega", "a", "b"]],
];

for (const [configuration, text, words] of cases) {
  test(`word pattern of ${configuration}: ${text}`, () => {
    const { wordPattern } = readJson(`languages/${configuration}.language-configuration.json`) as { wordPattern: string };
    assert.deepEqual(text.match(new RegExp(wordPattern, "g")), words);
  });
}
