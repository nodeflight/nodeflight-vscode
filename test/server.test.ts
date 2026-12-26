import assert from "node:assert/strict";
import { test } from "node:test";
import { setImmediate as settle } from "node:timers/promises";
import { MissingProgram } from "../src/program.ts";
import { crashWindow, type Launch, maxCrashes, Server, type ServerState, type Session } from "../src/server.ts";

class FakeSession implements Session {
  end: () => void = () => undefined;
  readonly ended = new Promise<void>((resolve) => {
    this.end = resolve;
  });
  stops = 0;

  async stop(): Promise<void> {
    this.stops += 1;
    await settle();
    this.end();
  }
}

/** Server whose launches succeed, unless `launch` replaces them. */
function setUp(launch?: Launch) {
  const sessions: FakeSession[] = [];
  const kinds: ServerState["kind"][] = [];
  const clock = { now: 0 };
  const server = new Server(
    launch ??
      (async () => {
        await settle();
        const session = new FakeSession();
        sessions.push(session);
        return session;
      }),
    (state) => kinds.push(state.kind),
    () => clock.now,
  );
  const crash = async () => {
    sessions.at(-1)?.end();
    for (let turn = 0; turn < 5; turn += 1) {
      await settle();
    }
  };
  return { server, sessions, kinds, clock, crash };
}

const hangingLaunch: Launch = (signal) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener("abort", () => {
      reject(new Error("killed"));
    });
  });

test("start and stop", async () => {
  const { server, sessions, kinds } = setUp();
  await server.restart();
  await server.stop();
  await settle();
  assert.deepEqual(kinds, ["starting", "running", "stopped"]);
  assert.deepEqual(sessions.map((session) => session.stops), [1]);
});

test("restart stops the running server first", async () => {
  const { server, sessions, kinds } = setUp();
  await server.restart();
  await server.restart();
  assert.deepEqual(kinds, ["starting", "running", "stopped", "starting", "running"]);
  assert.deepEqual(sessions.map((session) => session.stops), [1, 0]);
});

test("concurrent requests leave one server", async () => {
  const { server, sessions } = setUp();
  await server.restart();
  await Promise.all([server.restart(), server.restart(), server.restart()]);
  assert.equal(server.state.kind, "running");
  assert.equal(sessions.filter((session) => session.stops === 0).length, 1);

  const restarting = server.restart();
  await settle();
  await Promise.all([restarting, server.restart()]);
  assert.equal(server.state.kind, "running");
  assert.equal(sessions.filter((session) => session.stops === 0).length, 1);

  await Promise.all([server.restart(), server.stop()]);
  assert.equal(server.state.kind, "stopped");
  assert.ok(sessions.every((session) => session.stops === 1));
});

test("request during a start aborts the start", async () => {
  const { server, kinds } = setUp(hangingLaunch);
  const starting = server.restart();
  await settle();
  await server.stop();
  await starting;
  assert.deepEqual(kinds, ["starting", "stopped"]);
});

test("launch that completes in spite of the abort is stopped", async () => {
  const { server, sessions } = setUp();
  const starting = server.restart();
  await Promise.resolve();
  assert.equal(server.state.kind, "starting");
  await server.stop();
  await starting;
  assert.equal(server.state.kind, "stopped");
  assert.deepEqual(sessions.map((session) => session.stops), [1]);
});

test("failed start is not repeated, and restart works after it", async () => {
  let missing = true;
  const { server, kinds } = setUp(() =>
    missing ? Promise.reject(new MissingProgram("nflsp")) : Promise.resolve(new FakeSession()),
  );
  await server.restart();
  await settle();
  assert.deepEqual(kinds, ["starting", "failed"]);
  assert.deepEqual(server.state, { kind: "failed", failure: { kind: "missing" } });
  missing = false;
  await server.restart();
  assert.equal(server.state.kind, "running");
});

test("other errors of the start keep their text", async () => {
  const { server } = setUp(() => Promise.reject(new Error("exec format")));
  await server.restart();
  assert.deepEqual(server.state, { kind: "failed", failure: { kind: "start", detail: "exec format" } });
});

test("crashes restart the server up to the limit", async () => {
  const { server, sessions, kinds, crash } = setUp();
  await server.restart();
  for (let count = 0; count < maxCrashes; count += 1) {
    await crash();
    assert.equal(server.state.kind, "running");
  }
  await crash();
  assert.deepEqual(server.state, { kind: "failed", failure: { kind: "crashes" } });
  assert.equal(sessions.length, maxCrashes + 1);
  assert.equal(kinds.filter((kind) => kind === "failed").length, 1);

  await server.restart();
  await crash();
  assert.equal(server.state.kind, "running");
});

test("crashes outside of the window do not count", async () => {
  const { server, clock, crash } = setUp();
  await server.restart();
  for (let count = 0; count < 3 * maxCrashes; count += 1) {
    clock.now += crashWindow / maxCrashes;
    await crash();
    assert.equal(server.state.kind, "running");
  }
});
