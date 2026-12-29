import { test } from "node:test";
import { check, type Expectation } from "./grammar.ts";

const comment = "comment.line.double-slash";
const tag = "entity.name.tag";
const declared = "entity.name.function";
const key = "entity.other.attribute-name";
const number = "constant.numeric";
const string = "string.quoted.double";
const bare = "string.unquoted";
const object = "variable.other.object";
const output = "variable.other.enummember";
const parameter = "variable.parameter";
const invalid = "invalid.illegal";

const cases: [name: string, source: string, expected: Expectation[]][] = [
  ["format node", "nodeflight-graph version=1", [
    ["nodeflight-graph", "keyword.control"], ["version", key], ["=", "punctuation.separator.key-value"], ["1", number],
  ]],
  ["comments", '// a "b"\nat 1 2// c\ndoc "//" // d', [
    ['// a "b"', `${comment} !string`], ["2", number], ["// c", comment],
    ['"//"', `${string} !comment`], ["// d", comment],
  ]],
  ["position", "    at 40 380", [["at", tag], ["40", number], ["380", number]]],
  ["number forms", "a -1 +2.5 2.5e-3 0x08000000 -0x1F", [
    ["-1", number], ["+2.5", number], ["2.5e-3", number], ["0x08000000", number], ["-0x1F", number],
  ]],
  ["malformed numbers", "a 1_000 0b1 0o7 .5 1x", [
    ["1_000", invalid], ["0b1", invalid], ["0o7", invalid], [".5", invalid], ["1x", invalid],
  ]],
  ["booleans", "a #true x=#false", [["#true", "constant.language"], ["#false", "constant.language"]]],
  ["declared names", "block err module=sub_f {", [
    ["block", tag], ["err", declared], ["module", key], ["sub_f", "support.type"], ["{", "punctuation.section.block.begin"],
  ]],
  ["label with tags", 'label armed from="gate.out" {\n    at 300 90 orient=right\n    tag front {\n        at 420 90\n    }\n    tag rear {\n        at 90 90\n    }\n}', [
    ["label", tag], ["armed", declared], ["from", key], ["gate", object], [".", "punctuation.accessor"], ["out", output],
    ["{", "punctuation.section.block.begin"], ["at", tag], ["300", number], ["orient", key], ["right", bare],
    ["tag", tag], ["front", declared], ["at", tag], ["420", number], ["tag", tag], ["rear", declared],
  ]],
  ["label of an inport and reader of a tag", 'label now from="time" { tag a; tag b }\ninput in from="now.a"', [
    ["label", tag], ["now", declared], ["from", key], ["time", object], ["tag", tag], ["a", declared],
    [";", "punctuation.terminator"], ["tag", tag], ["b", declared], ["input", tag], ["in", declared],
    ["now", object], [".", "punctuation.accessor"], ["a", output],
  ]],
  ["label and tag as names and values", "block label module=tag\nlabels x", [
    ["block", tag], ["label", declared], ["module", key], ["tag", "support.type"], ["labels", tag], ["x", bare],
  ]],
  ["property key is not a declared name", "arg schedule=loop", [
    ["arg", tag], ["schedule", `${key} !entity.name`], ["loop", bare],
  ]],
  ["typed parameter", 'param gain type=float quantity="1/time"', [
    ["param", tag], ["gain", declared], ["float", "support.type"], ['"1/time"', `${string} !variable`],
  ]],
  ["identifier characters", "deployment nucleo-f746zg\nunit µ.x_1", [
    ["nucleo-f746zg", bare], ["unit", tag], ["µ.x_1", declared],
  ]],
  ["bare property values", "a kind=link graph=g param=gain other=abc", [
    ["link", "support.type"], ["graph", key], ["g", "support.type"], ["param", key], ["gain", parameter], ["abc", bare],
  ]],
  ["spaces around equals", "a type = float", [["type", key], ["float", "support.type"]]],
  ["strings and escapes", 'doc "a\\"b\\\\c\\n\\t\\x"', [
    ['"', "punctuation.definition.string.begin"], ["a", string], ['\\"', "constant.character.escape"],
    ["\\\\", "constant.character.escape"], ["\\n", "constant.character.escape"], ["\\t", "constant.character.escape"],
    ["\\x", invalid], ['"', "punctuation.definition.string.end"],
  ]],
  ["unterminated string", 'doc "abc\nat 1', [['"abc', `${string} ${invalid}`], ["at", `${tag} !string`], ["1", number]]],
  ["unterminated reference", 'input a from="x.y\nat 1', [['"x.y', invalid], ["at", `${tag} !string`]]],
  ["reference with output", 'input in from="gen/ph.out"', [
    ["input", tag], ["in", declared], ["from", key], ["gen/ph", object], [".", "punctuation.accessor"], ["out", output],
  ]],
  ["reference to inport", 'input in from="in"', [["input", tag], ["in", declared], ['"', string], ["in", object], ['"', "punctuation.definition.string.end"]]],
  ["non-string references", "a from=2.0\nparam g from=omega", [["2.0", number], ["omega", parameter]]],
  ["file names are not references", 'top "system.nfgraph"\nformat "0.1"', [
    ['"system.nfgraph"', `${string} !variable`], ['"0.1"', `${string} !variable`],
  ]],
  ["signals of a scenario", 'record "plant.out" "u"\nstimulus "setpoint" {\n    step at=0.1 to=1.0\n}\ncheck "ctrl.u" {', [
    ["record", tag], ["plant", object], ["out", output], ["u", object], ["stimulus", tag], ["setpoint", object],
    ["step", tag], ["at", key], ["0.1", number], ["to", key], ["1.0", number], ["check", tag], ["ctrl", object], ["u", output],
  ]],
  ["path of a playback", 'playback "../a/hover.nfrec" channel="imu.gyro_x" start=0.0', [
    ["playback", tag], ['"../a/hover.nfrec"', `${string} !variable`], ["channel", key], ["start", key], ["0.0", number],
  ]],
  ["param with a hierarchical name", 'param "ctrl/ki" 20.0\nparam lp_gain 20.0', [
    ["param", tag], ["ctrl/ki", `${parameter} ${string}`], ["20.0", number], ["param", tag], ["lp_gain", declared], ["20.0", number],
  ]],
  ["symbol", 'nodeflight-symbols version=1\nsymbol gain width=80 height=40 {\n    polygon -40 -20 -40 20 40 0\n    origin -12 0\n    param-name 0 0\n    port neg text="−" side=bottom\n}', [
    ["nodeflight-symbols", "keyword.control"], ["symbol", tag], ["gain", declared], ["width", key], ["80", number],
    ["polygon", tag], ["-40", number], ["origin", tag], ["-12", number], ["param-name", `${tag} !entity.name.function`],
    ["0", number], ["port", tag], ["neg", declared], ["text", key], ['"−"', string], ["side", key], ["bottom", bare],
  ]],
  ["symbols of a module", "symbol gain when=param", [["symbol", tag], ["gain", declared], ["when", key], ["param", bare]]],
  ["units and vectors", 'arg f type=float size=4 quantity="angle/time" unit="Hz"\noutput o unit="rpm"', [
    ["arg", tag], ["f", declared], ["type", key], ["float", "support.type"], ["size", key], ["4", number],
    ["unit", key], ['"Hz"', string], ["unit", `${key} !entity.name`], ['"rpm"', string],
  ]],
  ["pauses and limits of a scenario", 'schedule radio frequency=100 {\n    pause after=0.5 until=0.8\n}\nswitch 0.1 from=#false\nholds #false after=0.4\nchanges 0.2 from=#false within=0.0', [
    ["schedule", tag], ["radio", declared], ["pause", tag], ["after", key], ["0.5", number], ["until", key],
    ["switch", tag], ["0.1", number], ["from", key], ["#false", "constant.language"], ["holds", tag],
    ["#false", "constant.language"], ["changes", tag], ["0.2", number], ["within", key],
  ]],
  ["value node", 'value "gen/amp" 1.0\nvalue gen_amp 1.0', [
    ["value", tag], ["gen/amp", `${parameter} ${string}`], ["1.0", number], ["gen_amp", `${parameter} !entity`],
  ]],
  ["one-line children", "a { child x=1; other }\nb", [
    ["a", tag], ["{", "punctuation.section.block.begin"], ["child", tag], ["x", key], [";", "punctuation.terminator"],
    ["other", tag], ["}", "punctuation.section.block.end"], ["b", tag],
  ]],
  ["comment after brace", "output { // c\n    stage s\n}", [
    ["output", tag], ["// c", comment], ["stage", tag], ["s", declared],
  ]],
  ["block comment marks only the delimiters", "/* a\nat 1 */", [["/*", invalid], ["at", `!${invalid}`], ["*/", invalid]]],
  ["slashdash and type annotation", "a /-b (u8)1", [["/-", invalid], ["(u8)", invalid]]],
  ["line continuation", "a 1 \\\nb", [["\\", invalid], ["b", tag]]],
  ["raw and multi-line strings", 'a #"x"# """', [['#"x"#', invalid], ['"""', invalid]]],
  ["keywords", "a #null #inf true false null inf -inf nan x=true", [
    ["#null", invalid], ["#inf", invalid], ["true", invalid], ["false", invalid], ["null", invalid],
    ["inf", invalid], ["-inf", invalid], ["nan", invalid], ["true", invalid],
  ]],
  ["reserved prefix is an identifier", "a nanometre infix", [["nanometre", bare], ["infix", bare]]],
];

for (const [name, source, expected] of cases) {
  test(name, () => check("nodeflight-kdl", source, expected));
}
