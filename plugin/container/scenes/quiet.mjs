// The release's default, as a fresh install shows it: the plugin's settings `pages` and
// `threadList` left as installed (unset), in a window that never read `threadList` as on.
// bb's own thread list stays; the plugin has ONE entry in bb's navigation, which opens Automations
// under the strip of its six pages; and the entry is named by the setting `title` from the second
// load of the window on.
import { testId, visible } from "../browser.mjs";

const q = (id) => JSON.stringify(testId(id));
const TABS = `JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${testId("oats-tabs")}`)})[0]?.querySelectorAll('[role="tab"]') ?? []].map((tab) => [tab.innerText.replace(/\\s+\\d+$/, "").replace(/\\s+/g, " ").trim(), tab.getAttribute("aria-selected")]))`;
const SIX = (selected) => JSON.stringify(["Automations", "Agents", "Souls", "Capabilities", "Teams", "Machines"].map((label) => [label, String(label === selected)]));
/** bb's own navigation entries that carry `name` (a link or a button of bb's, on screen). */
const entries = (name) => `[...document.querySelectorAll("a, button")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('[data-testid^="oats-"]') && ((e.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(name)}) || e.innerText.trim().startsWith(${JSON.stringify(name)}))).length`;
const NAME = "Octoagents";

export const stages = {
  quiet: {
    label: "QT",
    quiet: true,
    enter: async ({ fake, statusWithRealIds, threads, untilSnapshot, bb, pagesAsInstalled }) => {
      fake({ status: { stdout: statusWithRealIds(threads) } });
      pagesAsInstalled();
      bb("plugin", "config", "oats", "unset", "threadList");
      bb("plugin", "config", "oats", "set", "title", NAME);
      await untilSnapshot((snapshot) => snapshot.ok === true && snapshot.agents.length === 8);
    },
    leave: async ({ bb, pages, ALL_PAGES }) => {
      bb("plugin", "config", "oats", "unset", "title");
      bb("plugin", "config", "oats", "set", "threadList", "true");
      pages(ALL_PAGES);
    },
  },
};

export default [
  {
    stage: "quiet",
    name: "the release's default: bb's own thread list, an agent's thread with its line, and ONE entry that opens Automations under the strip of the six pages",
    run: async ({ page, at, viewport, threads, check }) => {
      const mockups = threads.get("thr_mockups");
      await page.goto(`/projects/${mockups.projectId}/threads/${mockups.id}`);
      // The plugin is drawn (the agent's line under its thread's header), and the sidebar is not the plugin's.
      const line = await page.until(`${visible(testId("oats-identity-row"))} && document.querySelector(${q("oats-status-line")}) !== null`, 60);
      check(Boolean(line), `${at} an OATS agent's thread carries its line under the header`, await page.evaluate("document.body.innerText.slice(0, 300)"));
      const own = await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`);
      check(own === false, `${at} the thread list is bb's own: the plugin draws none`, String(own));
      if (!viewport.mobile) await page.shot(`quiet-${viewport.name}-thread`, { targets: true });

      // The entry's route: the first page that is shown, Automations, under the strip.
      await page.goto("/plugins/oats/oats");
      const first = await page.until(`${visible(testId("oats-automations-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(SIX("Automations"))} ? now : ""; })()`, 60);
      check(Boolean(first), `${at} the entry opens Automations, under ONE strip: Automations, Agents, Souls, Capabilities, Teams, Machines`, await page.evaluate(TABS));
      const label = await page.until(`(() => { const now = document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label") ?? ""; return now === ${JSON.stringify(NAME)} ? now : ""; })()`, 30);
      check(label === NAME, `${at} the strip is named by the setting title, at once`, String(label ?? (await page.evaluate(`document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label")`))));
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} beside the plugin's page the thread list is still bb's own`);
      await page.shot(`quiet-${viewport.name}-entry`, { targets: true });

      // The window has now read the settings: its next load registers the entry under the setting's name, and still no thread list.
      await page.goto("/plugins/oats/oats");
      await page.until(visible(testId("oats-automations-page")), 60);
      if (!viewport.mobile) {
        const named = await page.until(`${entries(NAME)} > 0 ? "named" : ""`, 30);
        check(named === "named", `${at} from the window's second load on, bb's navigation names the entry "${NAME}"`, await page.evaluate(`JSON.stringify([...document.querySelectorAll("a, button")].filter((e) => !e.closest('[data-testid^="oats-"]')).map((e) => (e.getAttribute("aria-label") ?? e.innerText).trim().slice(0, 30)).filter((text) => text !== "").slice(0, 40))`));
      }
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} and the thread list is bb's own after that load too`);

      // A tab is a route: Agents is the home's page, with the same strip.
      await page.evaluate(`document.querySelector(${q("oats-tab-home")}).click()`);
      const agents = await page.until(`location.pathname.endsWith("/plugins/oats/home") && ${visible(testId("oats-home-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(SIX("Agents"))} ? now : ""; })()`, 60);
      check(Boolean(agents), `${at} a press on Agents goes to the agents' page, the same strip over it, Agents selected`, await page.evaluate(`JSON.stringify([location.pathname, ${TABS}])`));
      await page.shot(`quiet-${viewport.name}-agents`, { targets: true });
    },
  },
];
