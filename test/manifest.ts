import { readJson } from "./grammar.ts";

interface Manifest {
  capabilities: { untrustedWorkspaces: { supported: string; restrictedConfigurations: string[] } };
  contributes: {
    languages: { id: string; extensions: string[]; configuration: string }[];
    grammars: { language: string; scopeName: string; path: string }[];
    configuration: { properties: Record<string, { default: unknown }> };
    taskDefinitions: { type: string; required: string[]; properties: Record<string, unknown> }[];
    problemPatterns: {
      name: string;
      regexp: string;
      file: number;
      line: number;
      column: number;
      severity: number;
      code: number;
      message: number;
    }[];
    problemMatchers: { name: string; pattern: string; applyTo: string; fileLocation: string[] }[];
  };
}

export const { capabilities, contributes } = readJson("package.json") as Manifest;
export const { languages, grammars } = contributes;
