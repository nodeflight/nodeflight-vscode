import { readJson } from "./grammar.ts";

interface Manifest {
  contributes: {
    languages: { id: string; extensions: string[]; configuration: string }[];
    grammars: { language: string; scopeName: string; path: string }[];
  };
}

export const { languages, grammars } = (readJson("package.json") as Manifest).contributes;
