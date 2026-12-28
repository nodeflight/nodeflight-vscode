import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, test } from "node:test";
import { projectsAbove } from "../src/projects.ts";

const directory = mkdtempSync(join(tmpdir(), "nodeflight-projects-"));
after(() => {
  rmSync(directory, { recursive: true });
});

/** Writes empty files and returns the directory that holds them. */
function files(name: string, ...paths: string[]): string {
  const base = join(directory, name);
  for (const path of paths) {
    mkdirSync(dirname(join(base, path)), { recursive: true });
    writeFileSync(join(base, path), "");
  }
  return base;
}

test("nearest directory with projects", async () => {
  const base = files("nearest", "top.nfproj", "a/a.nfproj", "a/lib/w/s.nfgraph", "a/.nfproj", "b/s.nfgraph");
  mkdirSync(join(base, "b", "directory.nfproj"));
  const top = [join(base, "top.nfproj")];
  assert.deepEqual(await projectsAbove(join(base, "a/lib/w/s.nfgraph"), base), [join(base, "a/a.nfproj")]);
  assert.deepEqual(await projectsAbove(join(base, "a/s.nfgraph"), base), [join(base, "a/a.nfproj")]);
  assert.deepEqual(await projectsAbove(join(base, "b/s.nfgraph"), base), top);
  assert.deepEqual(await projectsAbove(join(base, "missing/s.nfgraph"), base), top);
});

test("the search ends at the workspace folder", async () => {
  const base = files("folder", "top.nfproj", "a/b/s.nfgraph");
  const file = join(base, "a/b/s.nfgraph");
  assert.deepEqual(await projectsAbove(file, join(base, "a")), []);
  assert.deepEqual(await projectsAbove(file, join(base, "a/b")), []);
  assert.deepEqual(await projectsAbove(file, base), [join(base, "top.nfproj")]);
  assert.deepEqual(await projectsAbove(file, undefined), [join(base, "top.nfproj")]);
});

test("several projects in one directory", async () => {
  const base = files("several", "a.nfproj", "b.nfproj");
  const both = [join(base, "a.nfproj"), join(base, "b.nfproj")];
  assert.deepEqual(await projectsAbove(join(base, "build-b/main.nfnet"), base), [join(base, "b.nfproj")]);
  for (const file of [
    "s.nfgraph",
    "main.nfnet",
    "build/main.nfnet",
    "build-c/main.nfnet",
    "x/build-b/main.nfnet",
    "build-b/x/main.nfnet",
    "build-b/s.nfgraph",
  ]) {
    assert.deepEqual(await projectsAbove(join(base, file), base), both, file);
  }
  const single = files("single", "a.nfproj");
  assert.deepEqual(await projectsAbove(join(single, "build-b/main.nfnet"), single), [join(single, "a.nfproj")]);
});
