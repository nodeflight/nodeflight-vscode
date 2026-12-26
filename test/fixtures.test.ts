import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { extname } from "node:path";
import { test } from "node:test";
import { type Language, root, tokenize } from "./grammar.ts";
import { languages } from "./manifest.ts";

const fixtures = readdirSync(new URL("test/fixtures/", root), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => `${entry.parentPath}/${entry.name}`)
  .sort();

test("every file kind has a fixture or is written by no tool yet", () => {
  const covered = new Set(fixtures.map((path) => extname(path)));
  const missing = languages.flatMap((language) => language.extensions).filter((suffix) => !covered.has(suffix));
  assert.deepEqual(missing, []);
});

for (const path of fixtures) {
  test(path.slice(path.indexOf("fixtures/")), async () => {
    const language = languages.find((candidate) => candidate.extensions.includes(extname(path)));
    assert.ok(language, `Unknown file kind ${path}`);
    const source = readFileSync(path, "utf8");
    const scopes = await tokenize(language.id as Language, source);
    const failures = source.split("\n").flatMap((line, row) =>
      [...line.matchAll(/\S+/g)]
        .filter((match) =>
          Array.from({ length: match[0].length }, (_, i) => i).some((i) => {
            const names = scopes[row]?.[match.index + i] ?? [];
            return names.length === 0 || names.some((name) => name.startsWith("invalid."));
          }),
        )
        .map((match) => `${String(row + 1)}:${String(match.index + 1)}: ${match[0]}`),
    );
    assert.deepEqual(failures, []);
  });
}
