// Codex as a harness: the same launch with bb's codex provider, nothing of Claude's, the
// four names of a pi launch in the project's env, and what cannot be told of a Codex
// thread said so, never guessed.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { inspectAnswer } from "../../oats-package/capabilities/oats-bb/lib/threads.mjs";
import { processLook } from "../../oats-package/capabilities/oats-bb/lib/processes.mjs";
import { PATH_WITHOUT_BWRAP, VERSION, call, fakeBackend, fakeBbIn, projectRow, scratch, threadRow } from "../fixtures/harness.mjs";

const CODEX_MODEL = "gpt-6.2-astra";
// bb-app 0.50.1's answer to every `bb machine env` command: the names, never a value.
const envList = (names) => ({ builtInGit: { status: "not logged in" }, variables: names.map((name) => ({ name, value: null, secret: true, note: null })), inheritedVariables: [] });
const entry = (name, value, extra = {}) => ({ name, value, source: "kernel", ...extra });
const verbs = (bb) => bb.calls().map((c) => (c.argv[0] === "--version" ? "--version" : c.argv[1] === "list" && c.argv.includes("--archived") ? "thread list --archived" : c.argv.slice(0, c.argv[0] === "machine" ? 3 : 2).join(" ")));

async function setup(t, script = {}, backendOverrides = {}) {
  const { dir, home } = scratch(t);
  const backend = await fakeBackend(t, backendOverrides);
  const bb = fakeBbIn(dir, {
    "--version": { stdout: `${VERSION}\n` },
    "project list": { stdout: [projectRow("proj_a", home)] },
    "thread list": { stdout: [] },
    "thread spawn": { stdout: { id: "thr_new", projectId: "proj_a", environmentId: null, providerId: "codex", status: "starting" } },
    "machine env list": { stdout: envList([]) },
    "machine env set": { stdout: envList([]) },
    "machine env unset": { stdout: envList([]) },
    ...(typeof script === "function" ? script(home) : script),
  });
  const input = (extra = {}) => ({ home, instance: "cto-reviewer", harness: "codex", model: CODEX_MODEL, yolo: true, env: [entry("OATS_INSTANCE", "cto-reviewer"), entry("OATS_INSTANCE_HOME", home)], unset: [], args: [], pathPrepend: [join(home, ".oats", "bin")], promptFile: join(home, "TASK.md"), previous: null, ...extra });
  const run = (extra, options = {}) => call("launch", input(extra), { settings: backend.settings(), bb, ...options });
  const check = (launch, options = {}) => call("check", { home, soul: null, ...(launch ? { launch } : {}) }, { settings: backend.settings(), bb, ...options });
  return { dir, home, backend, bb, run, check, input };
}

test("a Codex launch spawns bb's codex provider in full mode, with the launch's model as it is written, in the home's project", async (t) => {
  const { home, backend, bb, run } = await setup(t);
  const answer = await run();
  assert.deepEqual(answer.result, { endpoint: { server: backend.server, projectId: "proj_a", threadId: "thr_new" } });
  const spawn = bb.calls().find((c) => c.argv[1] === "spawn");
  assert.deepEqual(spawn.argv, ["thread", "spawn", "--project", "proj_a", "--provider", "codex", "--model", CODEX_MODEL,
    "--environment", home, "--prompt-file", join(home, "TASK.md"), "--permission-mode", "full", "--title", "Cto reviewer", "--json"]);
  // The model is not looked up: bb's list of Codex's models is never asked for.
  assert.ok(!bb.calls().some((c) => c.argv[0] === "provider"), "no bb provider models");
});

test("a Codex launch with no model names none: bb's own default for Codex", async (t) => {
  const { bb, run } = await setup(t);
  assert.equal((await run({ model: null })).ok, true);
  assert.ok(!bb.calls().find((c) => c.argv[1] === "spawn").argv.includes("--model"));
});

test("a Codex launch asks bb for its codex provider's state on this machine, not Claude's nor pi's", async (t) => {
  // bb's Claude is signed out and it has no pi: neither holds up a Codex launch.
  const { backend, run } = await setup(t, {}, { provider: { providerId: "claude-code", status: "unauthenticated", loginCommand: "claude auth login" }, piProvider: null });
  assert.equal((await run()).ok, true);
  assert.deepEqual(backend.requests, ["/health", "/api/v1/system/providers/state?providerId=codex&hostId=host_1"]);
});

test("bb's Codex not signed in refuses a Codex launch before any effect: E_BACKEND_NOT_READY with bb's word and its login command", async (t) => {
  const { bb, run, check } = await setup(t, {}, { codexProvider: { providerId: "codex", status: "unauthenticated", statusMessage: null, installedVersion: "0.173.0", loginCommand: "codex login --device-auth" } });
  const answer = await run();
  assert.equal(answer.error.code, "E_BACKEND_NOT_READY");
  assert.match(answer.error.message, /bb reports its codex provider as unauthenticated: run `codex login --device-auth` as bb's user/);
  assert.deepEqual(verbs(bb), ["--version", "host list"], "bb was only read");
  // The check of the planned launch says the same, as what a person must do.
  const planned = await check({ harness: "codex", yolo: true, args: [] });
  assert.equal(planned.result.status, "authorization-required");
  assert.deepEqual(planned.result.problems.map((p) => p.code), ["E_BACKEND_NOT_READY"]);
  // And a Claude launch on the same bb is not held up by it.
  assert.equal((await check({ harness: "claude", yolo: true, args: [] })).result.status, "ready");
});

for (const status of ["not_installed", "unsupported_version"]) {
  test(`bb's codex provider ${status} refuses a Codex launch before any effect`, async (t) => {
    const { bb, run } = await setup(t, {}, { codexProvider: { providerId: "codex", status, statusMessage: null, loginCommand: "codex login --device-auth" } });
    const answer = await run();
    assert.equal(answer.error.code, "E_BACKEND_NOT_READY");
    assert.match(answer.error.message, new RegExp(`bb reports its codex provider as ${status}`));
    assert.deepEqual(verbs(bb), ["--version", "host list"]);
  });
}

test("a bb with several machines is asked for the Codex of the machine this deployment's threads run on", async (t) => {
  // The server's own machine has no Codex; the host daemon's machine has one, signed in.
  const { run } = await setup(t, {}, { codexProvider: { providerId: "codex", status: "not_installed", statusMessage: null }, hostProviders: { host_1: { codex: { providerId: "codex", status: "ready", statusMessage: null, installedVersion: "0.173.0" } } } });
  assert.equal((await run()).ok, true);
});

test("a Codex launch writes the four names a pi launch does into the home's bb project env, each value on stdin, before the spawn; no PATH is searched for codex", async (t) => {
  const { dir, home, bb, run } = await setup(t);
  // The PATH oats runs with holds node and no codex at all: bb starts Codex by its own process's PATH.
  const only = join(dir, "only-node");
  mkdirSync(only);
  symlinkSync(process.execPath, join(only, "node"));
  const answer = await run({ env: [entry("OATS_INSTANCE", "cto-reviewer"), entry("OATS_INSTANCE_HOME", home), entry("AWEB_IDENTITY_HOME", join(home, ".aweb-identity"), { source: "capability", capability: "oats.aweb" }), entry("AWEB_DELIVERY", "poll", { source: "capability", capability: "oats.aweb" })] }, { env: { PATH: only } });
  assert.equal(answer.ok, true, JSON.stringify(answer));
  const sets = bb.calls().filter((c) => c.argv[0] === "machine" && c.argv[2] === "set");
  assert.deepEqual(sets.map((c) => c.argv[3]).sort(), ["AWEB_IDENTITY_HOME", "OATS_INSTANCE", "OATS_INSTANCE_HOME", "PATH"]);
  const order = verbs(bb);
  assert.ok(order.lastIndexOf("machine env set") < order.indexOf("thread spawn"), "the env is whole before the thread starts");
  for (const set of sets) assert.ok(!set.argv.includes(home) && !set.argv.some((word) => word.includes(only)), "no value is an argument");
  const path = sets.find((c) => c.argv[3] === "PATH");
  assert.equal(path.stdin, `${join(home, ".oats", "bin")}:${only}`, "the home's kernel shim first, then the PATH oats runs with");
});

test("a Codex launch refuses a launch configuration's variable by name, naming Codex: bb would keep it in its database", async (t) => {
  const { home, bb, run } = await setup(t);
  const answer = await run({ env: [entry("OATS_INSTANCE", "cto-reviewer"), entry("OATS_INSTANCE_HOME", home), entry("OPENAI_API_KEY", "sk-not-a-key", { source: "launch-config-reference", secret: true })] });
  assert.equal(answer.error.code, "E_BACKEND_LAUNCH_ENV");
  assert.match(answer.error.message, /the launch sets OPENAI_API_KEY.*to a Codex thread but OATS_INSTANCE, OATS_INSTANCE_HOME, PATH and a capability's AWEB_IDENTITY_HOME/);
  assert.ok(!answer.error.message.includes("sk-not-a-key"), "never the value");
  assert.deepEqual(bb.calls(), []);
});

test("a Codex launch writes nothing of Claude's and does not read it: no .claude is made, and one that is not JSON is left as it is", async (t) => {
  const { home, run } = await setup(t);
  assert.equal((await run()).ok, true);
  assert.equal(existsSync(join(home, ".claude")), false);
  mkdirSync(join(home, ".claude"));
  writeFileSync(join(home, ".claude/settings.local.json"), "{ not json");
  assert.equal((await run()).ok, true);
  assert.equal(readFileSync(join(home, ".claude/settings.local.json"), "utf8"), "{ not json");
});

for (const [name, args] of [
  ["an argument of Codex's own", ["-c", "model_reasoning_effort=high"]],
  ["Codex's --yolo, which the kernel's own yolo already says", ["--yolo"]],
  ["Claude's --permission-mode", ["--permission-mode", "bypassPermissions"]],
]) {
  test(`every launch argument is refused for Codex, ${name}: E_BACKEND_LAUNCH_ARG naming it, bb never called`, async (t) => {
    const { bb, run, check } = await setup(t);
    const answer = await run({ args });
    assert.equal(answer.error.code, "E_BACKEND_LAUNCH_ARG");
    assert.ok(answer.error.message.includes(JSON.stringify(args[0])), answer.error.message);
    assert.match(answer.error.message, /bb starts Codex itself/);
    assert.deepEqual(bb.calls(), []);
    assert.deepEqual((await check({ harness: "codex", yolo: true, args })).result.problems.map((p) => p.code), ["E_BACKEND_LAUNCH_ARG"]);
  });
}

for (const [name, yolo] of [["yolo false", false], ["no choice", null]]) {
  test(`a Codex launch with ${name} is refused, whatever the command offers Claude: full mode only`, async (t) => {
    const { bb, run, check } = await setup(t);
    for (const sandboxedModes of [false, true]) {
      const answer = await run({ yolo }, { sandboxedModes });
      assert.equal(answer.error.code, "E_BACKEND_SANDBOXED_MODE");
      assert.match(answer.error.message, /launches Codex in bb's full mode only/);
      assert.match(answer.error.message, /--yolo.*Nothing was started$/);
    }
    assert.deepEqual(bb.calls(), []);
    const planned = await check({ harness: "codex", yolo, args: [] });
    assert.deepEqual(planned.result.problems.map((p) => p.code), ["E_BACKEND_SANDBOXED_MODE"]);
    assert.equal(planned.result.status, "needs-configuration");
  });
}

test("a Codex launch is never a resume: a launch that asks for one is refused, as for every harness", async (t) => {
  const { bb, run } = await setup(t);
  const answer = await run({ resume: { sessionId: "019a-codex" } });
  assert.equal(answer.error.code, "E_SESSION_START_FAILED");
  assert.match(answer.error.message, /does not resume by launching/);
  assert.deepEqual(bb.calls(), []);
});

test("a project that is also rooted elsewhere refuses a Codex launch before anything is changed: its env would reach the other root's threads", async (t) => {
  const { bb, run } = await setup(t, (home) => ({ "project list": { stdout: [{ ...projectRow("proj_a", home), sources: [...projectRow("proj_a", home).sources, { id: "src_other", projectId: "proj_a", type: "local_path", hostId: "host_1", path: "/srv/other", isDefault: false }] }] } }));
  const answer = await run();
  assert.equal(answer.error.code, "E_SESSION_START_FAILED");
  assert.match(answer.error.message, /one home is one bb project, and a pi or Codex launch writes the home's env into its project/);
  assert.ok(!verbs(bb).some((verb) => verb === "machine env set" || verb === "thread spawn"));
});

test("the check of a planned Codex launch reads bb's codex provider: ready in full mode, with the one warning that says what cannot be told of a Codex thread", async (t) => {
  const { backend, bb, check } = await setup(t, {}, { provider: { providerId: "claude-code", status: "unauthenticated", loginCommand: "claude auth login" } });
  const ready = await check({ harness: "codex", yolo: true, args: [], model: CODEX_MODEL });
  assert.equal(ready.result.status, "ready", JSON.stringify(ready.result));
  assert.deepEqual(ready.result.problems, []);
  assert.deepEqual(ready.result.warnings.map((warning) => warning.code), ["session-provider-codex-limits"]);
  assert.match(ready.result.warnings[0].message, /running unknown.*stopped with the host is not brought back.*in error must be stopped and started again.*never resumes a Codex conversation.*model is handed to bb unchecked/);
  assert.ok(ready.result.warnings[0].message.length <= 500, "whole in what the kernel relays");
  assert.ok(!backend.requests.some((url) => url.includes("providerId=claude-code") || url.includes("providerId=pi")));
  assert.ok(!bb.calls().some((c) => c.argv[0] === "provider"), "the model is not looked up");
  // On a host with no bubblewrap: Claude's sandbox is nothing a Codex launch runs in.
  const bare = await call("check", { home: null, soul: null, launch: { harness: "codex", yolo: true, args: [] } }, { settings: backend.settings(), bb, env: { PATH: PATH_WITHOUT_BWRAP } });
  assert.deepEqual(bare.result.warnings.map((warning) => warning.code), ["session-provider-codex-limits"]);
});

test("a readiness read with no planned launch asks nothing of bb's Codex: a deployment that runs Claude alone is not told of it", async (t) => {
  const { backend, check } = await setup(t, {}, { codexProvider: { providerId: "codex", status: "unauthenticated", statusMessage: null, loginCommand: "codex login --device-auth" } });
  const plain = await check();
  assert.equal(plain.result.status, "ready", JSON.stringify(plain.result));
  assert.ok(!backend.requests.some((url) => url.includes("providerId=codex")));
});

// What bb shows of a Codex thread, and what this host's processes cannot add.
test("a Codex thread in a turn reads running true, and a turn bb holds in line too: bb's own word, no process asked", (t) => {
  const { dir, home } = scratch(t);
  const look = processLook({ proc: join(dir, "no-such-proc") });
  const row = (status, extra = {}) => threadRow("thr_a", "proj_a", status, { providerId: "codex", ...extra });
  assert.deepEqual(inspectAnswer(row("active"), look, home), { present: true, state: "unknown", running: true });
  assert.deepEqual(inspectAnswer(row("idle", { queuedWork: "waiting" }), look, home), { present: true, state: "unknown", running: true });
});

test("a Codex thread at rest reads running null, never true and never false: nothing of this host says whose a loaded Codex is", (t) => {
  const { home } = scratch(t);
  // Whatever the processes hold: none is looked at for a Codex thread (a /proc that does not exist would throw).
  for (const look of [processLook(), processLook({ proc: join(home, "no-such-proc") })]) {
    for (const status of ["idle", "pending"]) {
      assert.deepEqual(inspectAnswer(threadRow("thr_a", "proj_a", status, { providerId: "codex" }), look, home), { present: true, state: "unknown", running: null }, status);
    }
  }
});

test("a Codex thread in error is an error: never there, never lost, and the message says the two ways back", (t) => {
  const { home } = scratch(t);
  const row = threadRow("thr_a", "proj_a", "error", { providerId: "codex" });
  assert.throws(() => inspectAnswer(row, processLook(), home), (error) => error.code === "E_SESSION_UNAVAILABLE"
    && /whether bb thread thr_a's agent process is still loaded cannot be told/.test(error.message)
    && /bb thread tell <thread id> <text>/.test(error.message) && /oats instance stop <name>.*a start is a new thread/.test(error.message));
});

test("inspect of a home whose Codex thread is idle answers present with running null, at the provider's pin too", async (t) => {
  const { dir, home } = scratch(t);
  const bb = fakeBbIn(dir, { "--version": { stdout: `${VERSION}\n` }, "thread list": { stdout: [threadRow("thr_a", "proj_a", "idle", { providerId: "codex", environmentPath: home })] } });
  const answer = await call("inspect", { home, endpoint: { server: "http://127.0.0.1:38886", projectId: "proj_a", threadId: "thr_a" } }, { settings: { version: VERSION, trust: "single-user" }, bb });
  assert.equal(answer.ok, true, JSON.stringify(answer));
  assert.equal(answer.result.present, true);
  assert.equal(answer.result.running, null);
});
