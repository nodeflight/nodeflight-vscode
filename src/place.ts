import path from "node:path";

/** What the graph editor shows of a project at first. */
export type Place =
  | { readonly kind: "project" }
  | { readonly kind: "graph"; readonly graph: string; readonly instance?: string; readonly block?: string };

const wholeProject: Place = { kind: "project" };

// `nfgui` ends with a usage error, which the user does not see, for every text that the checks below reject.
const maxNameLength = 64;
const maxPathLength = 1024;

function isName(text: string): boolean {
  return text.length <= maxNameLength && /^(?!(?:true|false|null|inf|nan)$)[A-Za-z_][A-Za-z0-9_]*$/.test(text);
}

function isHierarchicalName(text: string): boolean {
  return text.length <= maxNameLength && text.split("/").every(isName);
}

function isProjectPath(text: string): boolean {
  const components = text.replace(/^(?:\.\.\/)+/, "").split("/");
  return text.length <= maxPathLength && components.every((name) => /^(?!\.{1,2}$)[A-Za-z0-9._+-]+$/.test(name));
}

/** Reads the words after `#@ origin`. Returns the project alone for a peripheral and for a malformed annotation. */
function originPlace(words: readonly string[]): Place {
  const [graph, kind, name, instance] =
    /^(\S+) (block|param)=(\S+)(?: instance=(\S+))?$/.exec(words.join(" "))?.slice(1) ?? [];
  if (graph === undefined || !isProjectPath(graph) || name === undefined || !isName(name)) {
    return wholeProject;
  }
  if (instance !== undefined && !isHierarchicalName(instance)) {
    return wholeProject;
  }
  return {
    kind: "graph",
    graph,
    ...(instance === undefined ? {} : { instance }),
    ...(kind === "block" ? { block: name } : {}),
  };
}

/**
 * Returns the place that the annotation `#@ origin` of a line of a netlist names. The line, counted from 0, is an
 * annotation, or the instruction directly below the annotations.
 */
export function netlistPlace(text: string, line: number): Place {
  // VS Code, which counts the line, ends lines at the same characters.
  const lines = text.split(/\r\n|\r|\n/);
  // Only spaces separate the words of a netlist.
  const annotation = (index: number) => {
    const [marker, ...words] = (lines[index] ?? "").split(" ").filter((word) => word !== "");
    return marker === "#@" ? words : undefined;
  };
  let index = /^ *(?:mod|var|per)(?: |$)/.test(lines[line] ?? "") ? line - 1 : line;
  // `origin` is the first annotation of its group, so the nearest one is that of the line.
  for (let words = annotation(index); words !== undefined; words = annotation(--index)) {
    if (words[0] === "origin") {
      return originPlace(words.slice(1));
    }
  }
  return wholeProject;
}

/**
 * Returns the place of a graph file, and of one of its blocks, in a project. Returns the project alone for a file
 * whose path is no project path. Both files are given by their absolute paths.
 */
export function graphPlace(
  project: string,
  file: string,
  block: string | undefined,
  { dirname, relative, sep }: typeof path = path,
): Place {
  // For a file on another drive, `relative` returns the absolute path, which is no project path.
  const graph = relative(dirname(project), file).split(sep).join("/");
  if (!isProjectPath(graph)) {
    return wholeProject;
  }
  return { kind: "graph", graph, ...(block !== undefined && isName(block) ? { block } : {}) };
}
