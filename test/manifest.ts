import { readJson } from "./grammar.ts";

interface Manifest {
  capabilities: { untrustedWorkspaces: { supported: string; restrictedConfigurations: string[] } };
  contributes: {
    languages: { id: string; extensions: string[]; configuration: string }[];
    grammars: { language: string; scopeName: string; path: string }[];
    configuration: { properties: Record<string, { default: unknown }> };
  };
}

export const { capabilities, contributes } = readJson("package.json") as Manifest;
export const { languages, grammars } = contributes;
