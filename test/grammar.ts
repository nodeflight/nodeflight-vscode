// Tokenizes text with the grammars of the extension, as VS Code does.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import type * as TextMate from "vscode-textmate";
import type * as Oniguruma from "vscode-oniguruma";

// Both packages are UMD bundles, whose exports Node does not detect for named ESM imports.
const require = createRequire(import.meta.url);
const textmate = require("vscode-textmate") as typeof TextMate;
const oniguruma = require("vscode-oniguruma") as typeof Oniguruma;

export type Language = "nodeflight-kdl" | "nodeflight-netlist";

export const root = new URL("../", import.meta.url);

export function readJson(path: string): unknown {
  return JSON.parse(readFileSync(new URL(path, root), "utf8"));
}

await oniguruma.loadWASM(readFileSync(require.resolve("vscode-oniguruma/release/onig.wasm")));

const registry = new textmate.Registry({
  onigLib: Promise.resolve({
    createOnigScanner: (patterns) => new oniguruma.OnigScanner(patterns),
    createOnigString: (text) => new oniguruma.OnigString(text),
  }),
  loadGrammar: (scopeName) => {
    const path = `syntaxes/${scopeName.replace("source.", "")}.tmLanguage.json`;
    return Promise.resolve(textmate.parseRawGrammar(readFileSync(new URL(path, root), "utf8"), path));
  },
});

/** Returns the scopes of each character of each line, without the root scope. */
export async function tokenize(language: Language, text: string): Promise<string[][][]> {
  const grammar = await registry.loadGrammar(`source.${language}`);
  assert.ok(grammar);
  let state = textmate.INITIAL;
  return text.split("\n").map((line) => {
    const result = grammar.tokenizeLine(line, state);
    state = result.ruleStack;
    const characters: string[][] = [];
    for (const token of result.tokens) {
      for (let i = token.startIndex; i < Math.min(token.endIndex, line.length); i++) {
        characters[i] = token.scopes.slice(1);
      }
    }
    return characters;
  });
}

/**
 * Expects scopes on every character of a text: `[text, scopes]`. Scopes are space separated and
 * written without the language suffix; a leading `!` expects the absence of a scope prefix, and an
 * empty string expects no scope. Texts are searched in order, each after the previous one.
 */
export type Expectation = readonly [text: string, scopes: string];

export async function check(language: Language, source: string, expected: readonly Expectation[]): Promise<void> {
  const characters = (await tokenize(language, source)).flatMap((line) => [...line, []]);
  let from = 0;
  for (const [text, scopes] of expected) {
    const start = source.indexOf(text, from);
    assert.ok(start >= 0, `Missing text ${JSON.stringify(text)} in ${JSON.stringify(source)}`);
    from = start + text.length;
    for (let i = start; i < from; i++) {
      const actual = characters[i] ?? [];
      const where = `${JSON.stringify(text)} at ${String(i)} of ${JSON.stringify(source)}: ${actual.join(" ")}`;
      if (scopes === "") {
        assert.deepEqual(actual, [], where);
      }
      for (const scope of scopes.split(" ").filter(Boolean)) {
        if (scope.startsWith("!")) {
          assert.ok(!actual.some((name) => name.startsWith(scope.slice(1))), `${scope} ${where}`);
        } else {
          assert.ok(actual.includes(`${scope}.${language}`), `${scope} ${where}`);
        }
      }
    }
  }
}
