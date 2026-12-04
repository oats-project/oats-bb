// @vitest-environment jsdom
// The release's default: bb's own thread list stays (the setting `threadList` is off), the plugin
// has ONE entry in bb's navigation, named by the setting `title`, which opens the Agents page (test/agents/),
// and it says nothing on a thread it does not know to be an OATS agent's.
import { afterEach, beforeEach, expect, test } from "vitest";
import { waitFor } from "@testing-library/react";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import type { ExperimentalThreadHeaderRowProps, ExperimentalThreadTabProps } from "@get-bb/plugin-sdk/app";
import { ownThreadList, ownThreadListWhenUnset, registeredTitle, threadListOf, titleOf } from "../../app/mode";
import { showEveryPageWhenUnset } from "../../app/workspace/pages";
import { handlers, loadApp, resetApp, sidebarThreads } from "../helpers/render";
import type { Contract } from "../helpers/render";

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

const tabsOf = (container: HTMLElement) => Array.from(container.querySelector('[role="tablist"]')!.querySelectorAll('[role="tab"]')).map((tab) => [tab.textContent!.replace(/\d+$/, ""), tab.getAttribute("aria-selected")]);

test("by default the plugin registers no thread list, and ONE navigation entry, named OATS", async () => {
  const app = await loadApp();
  expect(app.threadLists).toEqual([]);
  const listed = app.navPanels.filter((panel) => panel.experimental_hideFromNavigation !== true);
  expect(listed.map((panel) => [panel.id, panel.path, panel.title])).toEqual([["oats", "oats", "OATS"]]);
});

test("the entry's name is the setting `title` as the window last read it; the thread list is registered only where `threadList` was read as on", async () => {
  localStorage.setItem("oats.title", "Octoagents");
  localStorage.setItem("oats.threadList", "true");
  expect([registeredTitle(), ownThreadList()]).toEqual(["Octoagents", true]);
  const app = await loadApp();
  expect(app.navPanels.find((panel) => panel.id === "oats")!.title).toBe("Octoagents");
  expect(app.threadLists.map((list) => list.id)).toEqual(["agents"]);
  expect(app.tabs[0]!.title).toBe("Octoagents");
});

test("a title is one bounded line, and the default where it is empty; threadList is on only for true", () => {
  expect([titleOf("  Octo\n agents "), titleOf(""), titleOf(undefined), titleOf("x".repeat(60)).length]).toEqual(["Octo agents", "OATS", "OATS", 40]);
  expect([threadListOf(true), threadListOf("true"), threadListOf(false), threadListOf(undefined), threadListOf("yes")]).toEqual([true, true, false, false, false]);
});

test("what the settings say is kept for the window's next load, and a setting back at its default is forgotten", async () => {
  const app = await loadApp();
  const overlay = app.appOverlays[0]!;
  const set = renderSlot<object, Contract>(overlay, {}, { rpc: handlers(), sidebarThreads: sidebarThreads(), settings: { title: "Octoagents", threadList: true } });
  await waitFor(() => expect([localStorage.getItem("oats.title"), localStorage.getItem("oats.threadList")]).toEqual(["Octoagents", "true"]));
  set.unmount();
  const unset = renderSlot<object, Contract>(overlay, {}, { rpc: handlers(), sidebarThreads: sidebarThreads(), settings: { title: "OATS", threadList: false } });
  await waitFor(() => expect([localStorage.getItem("oats.title"), localStorage.getItem("oats.threadList")]).toEqual([null, null]));
  unset.unmount();
});

test("the entry opens Agents, the ONE page of the agents and the automations, under a strip of five tabs named by the title", async () => {
  const app = await loadApp();
  const entry = app.navPanels.find((panel) => panel.id === "oats")!;
  const slot = renderSlot<{ subPath: string }, Contract>(entry, { subPath: "" }, { rpc: handlers(), sidebarThreads: sidebarThreads(), settings: { title: "Octoaction" } });
  await slot.findByTestId("oats-agents-page");
  await slot.findByTestId("oats-agents-automations");
  expect(tabsOf(slot.container)).toEqual([["Agents", "true"], ["Souls", "false"], ["Capabilities", "false"], ["Teams", "false"], ["Machines", "false"]]);
  expect(slot.container.querySelector('[role="tablist"]')!.getAttribute("aria-label")).toBe("Octoaction");
  (slot.getByTestId("oats-tab-souls") as HTMLElement).click();
  expect(slot.inspection.navigateCalls).toEqual([{ method: "toPluginPanel", path: "souls" }]);
});

test("the entry opens the first page that is shown: the agents alone where Automations is not, a tab of the Workspace where neither is", async () => {
  const app = await loadApp();
  const entry = app.navPanels.find((panel) => panel.id === "oats")!;
  const open = (pages: string) => renderSlot<{ subPath: string }, Contract>(entry, { subPath: "" }, { rpc: handlers(), sidebarThreads: sidebarThreads(), settings: { pages } });
  const agents = open("home, souls");
  await agents.findByTestId("oats-agents-page");
  expect(tabsOf(agents.container)).toEqual([["Agents", "true"], ["Souls", "false"]]);
  expect(agents.queryByTestId("oats-agents-automations")).toBeNull();
  agents.unmount();
  const teams = open("teams, machines");
  await teams.findByTestId("oats-teams-page");
  teams.unmount();
});

test("the routes `home` and `automations` (with no row) are the same page, and neither is listed in bb's navigation", async () => {
  const app = await loadApp();
  for (const id of ["home", "automations"]) {
    const panel = app.navPanels.find((candidate) => candidate.id === id)!;
    expect(panel.experimental_hideFromNavigation).toBe(true);
    const slot = renderSlot<{ subPath: string }, Contract>(panel, { subPath: "" }, { rpc: handlers(), sidebarThreads: sidebarThreads() });
    await slot.findByTestId("oats-agents-page");
    await waitFor(() => expect(tabsOf(slot.container).map(([label, selected]) => `${label}:${selected}`)).toEqual(["Agents:true", "Souls:false", "Capabilities:false", "Teams:false", "Machines:false"]));
    slot.unmount();
    resetApp();
  }
});

async function visible(threadId: string): Promise<boolean> {
  const app = await loadApp();
  const useVisible = (app.tabs[0]! as { useVisible?: (props: ExperimentalThreadTabProps) => boolean }).useVisible!;
  let latest: boolean | null = null;
  let snapshots = 0;
  const rpc = handlers();
  const slot = renderSlot<object, Contract>(
    {
      component: function Visible() {
        latest = useVisible({ threadId } as ExperimentalThreadTabProps);
        return null;
      },
    },
    {},
    { sidebarThreads: sidebarThreads(), rpc: { ...rpc, snapshot: (input) => (snapshots++, rpc.snapshot(input)) } },
  );
  await waitFor(() => expect(snapshots).toBe(1));
  await new Promise((resolve) => setTimeout(resolve, 0));
  slot.unmount();
  return latest!;
}

test("the thread's tab is on an OATS agent's thread only; where the plugin draws the thread list itself, on every thread", async () => {
  expect([await visible("thr_ci"), await visible("thr_not_an_agent")]).toEqual([true, false]);
  resetApp();
  ownThreadListWhenUnset(true);
  expect(await visible("thr_not_an_agent")).toBe(true);
});

test("while OATS cannot be read, a thread's header says nothing of it", async () => {
  const app = await loadApp();
  const failed = () => ({ ok: false as const, at: "2026-11-24T10:00:00.000Z", code: "PLUGIN_OATS_MISSING", message: "oats was not found on checks.", machine: "checks", last: null });
  let asked = 0;
  const rpc = handlers({ snapshot: () => (asked++, failed()) as never });
  const row = renderSlot<ExperimentalThreadHeaderRowProps, Contract>(app.threadHeaderRows[0]!, { threadId: "thr_ci", projectId: "proj_ci", environment: null }, { rpc, sidebarThreads: sidebarThreads() });
  await waitFor(() => expect(asked).toBeGreaterThan(0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  expect(row.container.querySelector('[data-testid="oats-identity-row"]')).toBeNull();
});
