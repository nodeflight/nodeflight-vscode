import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import { readJson, root } from "./grammar.ts";
import { capabilities, contributes, grammars, languages } from "./manifest.ts";

test("contribution paths exist", () => {
  const paths = [...languages.map((language) => language.configuration), ...grammars.map((grammar) => grammar.path)];
  for (const path of paths) {
    assert.ok(existsSync(new URL(path, root)), path);
  }
});

test("extensions of the languages", () => {
  assert.deepEqual(
    Object.fromEntries(languages.map((language) => [language.id, language.extensions])),
    {
      "nodeflight-kdl": [
        ".nfproj", ".nflib", ".nfgraph", ".nfhw", ".nfvars", ".nfscen", ".nfman", ".nfcat", ".nfmod", ".nfsym",
        ".nfunits", ".nfboard", ".nfperiph", ".nfchip",
      ],
      "nodeflight-netlist": [".nfnet"],
    },
  );
});

test("scope names match the grammar files", () => {
  assert.deepEqual(grammars.map((grammar) => grammar.language), languages.map((language) => language.id));
  for (const grammar of grammars) {
    assert.equal(grammar.scopeName, `source.${grammar.language}`);
    assert.equal((readJson(grammar.path) as { scopeName: string }).scopeName, grammar.scopeName);
  }
});

test("untrusted workspaces cannot set the program that runs", () => {
  const { supported, restrictedConfigurations } = capabilities.untrustedWorkspaces;
  assert.equal(supported, "limited");
  const program = Object.keys(contributes.configuration.properties).filter((name) => /\.(path|args)$/.test(name));
  assert.deepEqual(restrictedConfigurations, program);
});
