// @vitest-environment jsdom
// The expert's dock: one row at the bottom of the plugin's pages (the settings `expert` and
// `expertName`). What a person writes goes to the newest agent of that soul that may be written
// to; with none, one is started with the text as its task. No expert set: no dock.
import { afterEach, beforeEach, expect, test } from "vitest";
import { fireEvent, waitFor } from "@testing-library/react";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { ownThreadListWhenUnset } from "../../app/mode";
import { showEveryPageWhenUnset } from "../../app/workspace/pages";
import { fixtureAgents } from "../helpers/fixtures";
import { handlers, loadApp, resetApp, sidebarThreads } from "../helpers/render";
import type { Contract, Handlers } from "../helpers/render";

beforeEach(() => {
  ownThreadListWhenUnset(false);
  showEveryPageWhenUnset(false);
  localStorage.clear();
});
afterEach(() => {
  resetApp();
  localStorage.clear();
  ownThreadListWhenUnset(true);
  showEveryPageWhenUnset(true);
});

const SDK = { threads: { interactions: { list: async () => [] as never }, send: async () => ({ ok: true }) as never } };

async function page({ settings, over = {}, panel = "oats" }: { settings?: Record<string, string | number | boolean>; over?: Partial<Handlers>; panel?: string } = {}) {
  const app = await loadApp();
  const entry = app.navPanels.find((candidate) => candidate.id === panel)!;
  return renderSlot<{ subPath: string }, Contract>(entry, { subPath: "" }, { rpc: handlers({ ...over }, fixtureAgents()), sidebarThreads: sidebarThreads(), sdk: SDK, ...(settings === undefined ? {} : { settings }) });
}
/** A soul of the fixture roster with an agent that may be written to, and one no agent has. */
const working = () => fixtureAgents().find((agent) => agent.instance === "redesign-ui-lead")!;

test("with no expert set there is no dock, and the page is as it was", async () => {
  const slot = await page();
  await slot.findByTestId("oats-agents-page");
  expect(slot.queryByTestId("oats-dock")).toBeNull();
});

test("the dock is on every page of the strip, named as the setting says, under what scrolls", async () => {
  const soul = working().soul;
  const slot = await page({ settings: { expert: soul, expertName: "Desk expert" } });
  const dock = await slot.findByTestId("oats-dock");
  expect((slot.getByTestId("oats-dock-text") as HTMLInputElement).placeholder).toBe("Ask Desk expert");
  // The dock is no part of what scrolls: it follows the page's scroll area.
  expect(slot.getByTestId("oats-agents-page").contains(dock)).toBe(false);
  expect(slot.getByTestId("oats-agents-page").compareDocumentPosition(dock) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  slot.unmount();
  resetApp();
  const souls = await page({ settings: { expert: soul }, panel: "souls" });
  await souls.findByTestId("oats-dock");
  // With no name of its own, the expert is its soul in words.
  expect((souls.getByTestId("oats-dock-text") as HTMLInputElement).placeholder).not.toContain("-");
});

test("what is written goes to the newest agent of the expert's soul, through bb's own send to its thread", async () => {
  const agent = working();
  const slot = await page({ settings: { expert: agent.soul } });
  const dock = await slot.findByTestId("oats-dock");
  await waitFor(() => expect(dock.dataset.target).toBe(agent.instance));
  const send = slot.getByTestId("oats-dock-send") as HTMLButtonElement;
  expect(send.disabled).toBe(true);
  fireEvent.change(slot.getByTestId("oats-dock-text"), { target: { value: "Add a soul for support triage." } });
  fireEvent.click(send);
  await waitFor(() => expect(slot.getByTestId("oats-dock-said").textContent).toBe("Sent"));
  expect(slot.inspection.sdkCalls.filter((call) => call.method === "threads.send")).toEqual([
    { method: "threads.send", args: [{ threadId: agent.threadId, mode: "auto", input: [{ type: "text", text: "Add a soul for support triage.", mentions: [] }] }] },
  ]);
  expect(slot.inspection.rpcCalls.some((call) => call.method === "spawn")).toBe(false);
  expect((slot.getByTestId("oats-dock-text") as HTMLInputElement).value).toBe("");
  // Its thread is one press away.
  fireEvent.click(slot.getByTestId("oats-dock-open"));
  expect(slot.inspection.navigateCalls.at(-1)).toMatchObject({ method: "toThread" });
});

test("with no agent of the expert's soul, the first message starts one with the text as its task", async () => {
  const asked: unknown[] = [];
  const slot = await page({ settings: { expert: "workspace-setup-expert", expertName: "Setup expert" }, over: { spawn: ((input: unknown) => { asked.push(input); return { instance: "workspace-setup-expert-1", threadId: "thr_new" }; }) as never } });
  const dock = await slot.findByTestId("oats-dock");
  expect(dock.dataset.target).toBe("");
  expect(slot.queryByTestId("oats-dock-open")).toBeNull();
  fireEvent.change(slot.getByTestId("oats-dock-text"), { target: { value: "Why does the weekly brief not run?" } });
  fireEvent.click(slot.getByTestId("oats-dock-send"));
  await waitFor(() => expect(slot.getByTestId("oats-dock-said").textContent).toBe("Started Workspace setup expert 1"));
  expect(asked).toHaveLength(1);
  expect(asked[0]).toMatchObject({ soul: "workspace-setup-expert", task: "Why does the weekly brief not run?" });
  expect(slot.inspection.sdkCalls.some((call) => call.method === "threads.send")).toBe(false);
});

test("a send that fails says so in two words, keeps the text, and gives the reason as its title", async () => {
  const slot = await page({ settings: { expert: "workspace-setup-expert" }, over: { spawn: (() => { throw new Error("bb is not ready to launch this agent"); }) as never } });
  await slot.findByTestId("oats-dock");
  fireEvent.change(slot.getByTestId("oats-dock-text"), { target: { value: "Hello" } });
  fireEvent.click(slot.getByTestId("oats-dock-send"));
  await waitFor(() => expect(slot.getByTestId("oats-dock-said").textContent).toBe("Not sent"));
  expect(slot.getByTestId("oats-dock-said").getAttribute("title")).toContain("not ready");
  expect((slot.getByTestId("oats-dock-text") as HTMLInputElement).value).toBe("Hello");
});

test("Alt+J puts the cursor in the dock from anywhere on the page, and on an empty dock lets go again; the dock says the chord while it is at rest", async () => {
  const slot = await page({ settings: { expert: working().soul } });
  const field = (await slot.findByTestId("oats-dock-text")) as HTMLInputElement;
  await waitFor(() => expect(field.disabled).toBe(false));
  expect(field.getAttribute("aria-keyshortcuts")).toBe("Alt+J");
  expect(slot.getByTestId("oats-dock-keys").textContent).toBe("Alt J");
  // A plain j, or the chord with another modifier, is not it.
  fireEvent.keyDown(document.body, { key: "j", code: "KeyJ" });
  fireEvent.keyDown(document.body, { key: "j", code: "KeyJ", altKey: true, ctrlKey: true });
  expect(document.activeElement).not.toBe(field);
  // From another control of the page (a Mac types "∆" for Alt+J: the key's place counts).
  slot.getByTestId("oats-tab-setup").focus();
  expect(fireEvent.keyDown(document.activeElement!, { key: "∆", code: "KeyJ", altKey: true })).toBe(false);
  expect(document.activeElement).toBe(field);
  await waitFor(() => expect(slot.queryByTestId("oats-dock-keys")).toBeNull());
  // With words in it the chord keeps the cursor there; empty, it lets go.
  fireEvent.change(field, { target: { value: "hello" } });
  fireEvent.keyDown(field, { key: "j", code: "KeyJ", altKey: true });
  expect(document.activeElement).toBe(field);
  fireEvent.change(field, { target: { value: "" } });
  fireEvent.keyDown(field, { key: "j", code: "KeyJ", altKey: true });
  expect(document.activeElement).not.toBe(field);
});

test("with no expert set, Alt+J does nothing", async () => {
  const slot = await page();
  await slot.findByTestId("oats-agents-page");
  expect(fireEvent.keyDown(document.body, { key: "j", code: "KeyJ", altKey: true })).toBe(true);
});
