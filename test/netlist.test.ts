import { test } from "node:test";
import { check, type Expectation } from "./grammar.ts";

const keyword = "keyword.control";
const comment = "comment.line.number-sign";
const name = "entity.name.function";
const type = "support.type";
const number = "constant.numeric";
const constant = "constant.language";
const object = "variable.other.object";
const output = "variable.other.enummember";
const word = "variable.other.readwrite";
const string = "string.quoted.double";
const bare = "string.unquoted";
const key = "entity.other.attribute-name";

const cases: [title: string, source: string, expected: Expectation[]][] = [
  ["comment lines", "# a \"b\n  # c\nsch s 1", [['# a "b', comment], ["# c", comment], ["sch", keyword]]],
  ["number sign inside a line", "mod a t #x # y", [["#x", `${word} !comment`], ["#", "!comment"], ["y", "!comment"]]],
  ["begin and end", "begin boot 0.1\nend boot", [
    ["begin", keyword], ["boot", "entity.name.section"], ["0.1", number], ["end", keyword], ["boot", "entity.name.section"],
  ]],
  ["peripheral", "per uart_st uart3 pin_d08 pin_none dma_1_4 dma_none", [
    ["per", keyword], ["uart_st", name], ["uart3", type], ["pin_d08", "support.constant"], ["pin_none", constant],
    ["dma_1_4", "support.constant"], ["dma_none", constant],
  ]],
  ["schedule", "  sch fast 4", [["sch", keyword], ["fast", name], ["4", number]]],
  ["unnamed module", "mod - stdout uart_st", [["mod", keyword], ["-", constant], ["stdout", type], ["uart_st", word]]],
  ["minus and negative numbers", "mod m t - -3.14 -1 .5 3. 1e3 +1 -2.5e3 true false", [
    ["-", constant], ["-3.14", `${number} !constant.language`], ["-1", number], [".5", number], ["3.", number],
    ["1e3", word], ["+1", word], ["-2.5e3", `${word} !${object}`],
    ["true", constant], ["false", constant],
  ]],
  ["links", "mod lp/err sub_f fast gen/add.out lp/int.out", [
    ["lp/err", name], ["sub_f", type], ["fast", word], ["gen/add", object], [".", "punctuation.accessor"], ["out", output],
    ["lp/int", object], ["out", output],
  ]],
  ["link splits at the first dot", "mod m t a.b.c 1.2.3 12abc", [
    ["a", object], [".", "punctuation.accessor"], ["b.c", output], ["1.2.3", `${word} !variable.other.object`], ["12abc", word],
  ]],
  ["parameter reference", "mod m t @gen/omega", [
    ["@", "punctuation.definition.variable"], ["gen/omega", "variable.parameter"],
  ]],
  ["variable", "var gen/amp float 1 -100 100", [
    ["var", keyword], ["gen/amp", name], ["float", "storage.type"], ["1", number], ["-100", number], ["100", number],
  ]],
  ["include", "inc /int/defaults.nfnet", [["inc", keyword], ["/int/defaults.nfnet", `${bare} !variable`]]],
  ["quoted part of a word", 'mod m t key="a b" 3', [["key=", word], ['"a b"', string], ["3", number]]],
  ["unterminated quote", 'mod m t "a b\nsch s 1', [['"a b', string], ["sch", `${keyword} !string`], ["1", number]]],
  ["unterminated quote in a name", 'mod "a b\nsch s 1', [['"a b', name], ["sch", `${keyword} !string`]]],
  ["tabs do not separate", "mod\tm t", [["mod\tm t", ""]]],
  ["unknown instruction", "modx a 1\nfoo b.c", [["modx a 1", ""], ["foo b.c", ""]]],
  ["instruction only as first word", "mod m t end var", [["end", `${word} !keyword`], ["var", `${word} !keyword`]]],
  ["origin annotation", "#@ origin nf-wave/sine_gen.nfgraph block=ph instance=gen", [
    ["#@", "punctuation.definition.annotation meta.annotation"], ["origin", "keyword.other.annotation"],
    ["nf-wave/sine_gen.nfgraph", `${bare} meta.annotation !variable`], ["block", key], ["ph", bare],
    ["instance", key], ["gen", bare],
  ]],
  ["rate annotation", "#@ rate in_1 gen/add.out slow 100 fast 1000\nsch s 1", [
    ["rate", "keyword.other.annotation"], ["in_1", bare], ["gen/add", object], ["out", output], ["100", number],
    ["1000", number], ["sch", `${keyword} !meta`],
  ]],
  ["unknown annotation", "#@ later x", [["later", "keyword.other.annotation"], ["x", bare]]],
];

for (const [title, source, expected] of cases) {
  test(title, () => check("nodeflight-netlist", source, expected));
}
