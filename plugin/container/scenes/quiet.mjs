// The release's default, as a fresh install shows it: the plugin's settings `pages` and
// `threadList` left as installed (unset), in a window that never read `threadList` as on.
// bb's own thread list stays; the plugin has ONE entry in bb's navigation, which opens Agents (the
// ONE page of the agents and the automations together) under a strip of five tabs; and the entry is
// named by the setting `title` from the second load of the window on.
import { testId, visible } from "../browser.mjs";

const q = (id) => JSON.stringify(testId(id));
const TABS = `JSON.stringify([...document.querySelectorAll(${JSON.stringify(`${testId("oats-tabs")}`)})[0]?.querySelectorAll('[role="tab"]') ?? []].map((tab) => [tab.innerText.replace(/\\s+\\d+$/, "").replace(/\\s+/g, " ").trim(), tab.getAttribute("aria-selected")]))`;
const FIVE = (selected) => JSON.stringify(["Agents", "Souls", "Capabilities", "Teams", "Machines"].map((label) => [label, String(label === selected)]));
const text = (id) => `(document.querySelector(${q(id)})?.innerText ?? "").replace(/\\s+/g, " ").trim()`;
const SECTIONS = ["oats-agents-head", "oats-agents-needs", "oats-agents-working", "oats-agents-problems", "oats-agents-automations", "oats-agents-runs", "oats-agents-idle"];
/** bb's own navigation entries that carry `name` (a link or a button of bb's, on screen). */
const entries = (name) => `[...document.querySelectorAll("a, button")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('[data-testid^="oats-"]') && ((e.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(name)}) || e.innerText.trim().startsWith(${JSON.stringify(name)}))).length`;
const NAME = "Octoaction";

export const stages = {
  quiet: {
    label: "QT",
    quiet: true,
    enter: async ({ fake, statusWithRealIds, threads, untilSnapshot, bb, pagesAsInstalled }) => {
      fake({ status: { stdout: statusWithRealIds(threads) } });
      pagesAsInstalled();
      bb("plugin", "config", "oats", "unset", "threadList");
      bb("plugin", "config", "oats", "set", "title", NAME);
      bb("plugin", "config", "oats", "set", "reports", "desk");
      await untilSnapshot((snapshot) => snapshot.ok === true && snapshot.agents.length === 8);
    },
    leave: async ({ bb, pages, ALL_PAGES }) => {
      bb("plugin", "config", "oats", "unset", "title");
      bb("plugin", "config", "oats", "unset", "reports");
      bb("plugin", "config", "oats", "set", "threadList", "true");
      pages(ALL_PAGES);
    },
  },
};

export default [
  {
    stage: "quiet",
    name: "the release's default: bb's own thread list, an agent's thread with its line, and ONE entry that opens Agents, the one page of the agents and the automations",
    run: async ({ page, at, viewport, threads, check }) => {
      const mockups = threads.get("thr_mockups");
      await page.goto(`/projects/${mockups.projectId}/threads/${mockups.id}`);
      // The plugin is drawn (the agent's line under its thread's header), and the sidebar is not the plugin's.
      const line = await page.until(`${visible(testId("oats-identity-row"))} && document.querySelector(${q("oats-status-line")}) !== null`, 60);
      check(Boolean(line), `${at} an OATS agent's thread carries its line under the header`, await page.evaluate("document.body.innerText.slice(0, 300)"));
      const own = await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`);
      check(own === false, `${at} the thread list is bb's own: the plugin draws none`, String(own));
      if (!viewport.mobile) await page.shot(`quiet-${viewport.name}-thread`, { targets: true });

      // The entry's route: Agents, under the strip. No Automations tab: the automations are on this page.
      await page.goto("/plugins/oats/oats");
      const first = await page.until(`${visible(testId("oats-agents-page"))} && document.querySelector(${q("oats-agents-automations")}) !== null && (() => { const now = ${TABS}; return now === ${JSON.stringify(FIVE("Agents"))} ? now : ""; })()`, 60);
      check(Boolean(first), `${at} the entry opens Agents, under ONE strip: Agents, Souls, Capabilities, Teams, Machines`, await page.evaluate(TABS));
      const label = await page.until(`(() => { const now = document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label") ?? ""; return now === ${JSON.stringify(NAME)} ? now : ""; })()`, 30);
      check(label === NAME, `${at} the strip is named by the setting title, at once`, String(label ?? (await page.evaluate(`document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label")`))));
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} beside the plugin's page the thread list is still bb's own`);

      // The page: a summary line, then what needs you, who works, what is not right, the automations, the runs, who is idle.
      await page.until(`document.querySelector(${q("oats-agents-runs")}) !== null`, 30);
      const summary = await page.evaluate(text("oats-agents-summary"));
      check(summary !== "" && summary.split(" · ").every((part) => /^\d+ (agents? works?|needs? you|problems?)$/.test(part)), `${at} the page starts with one line that counts who works, who needs you and what is not right`, summary);
      const order = await page.evaluate(`JSON.stringify(${JSON.stringify(SECTIONS)}.filter((id) => document.querySelector('[data-testid="' + id + '"]') !== null).map((id) => [id, Math.round(document.querySelector('[data-testid="' + id + '"]').getBoundingClientRect().top)]))`);
      const tops = JSON.parse(order);
      check(tops.length >= 5 && tops.every(([, top], index) => index === 0 || top > tops[index - 1][1]) && tops[0][0] === "oats-agents-head" && tops.some(([id]) => id === "oats-agents-automations") && tops.some(([id]) => id === "oats-agents-runs"), `${at} its sections follow each other in one column, what needs you before the rest, the automations and the recent runs on the same page`, order);
      const headings = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-page")}).querySelectorAll("h2")].map((h) => h.innerText.replace(/\\s+/g, " ").trim()))`);
      check(/Automations ?\d+/i.test(headings) && /Recent runs ?\d+/i.test(headings) && /Problems ?\d+/i.test(headings), `${at} each section's heading is its name and its count`, headings);
      const sentences = await page.evaluate(`JSON.stringify([...document.querySelectorAll(${q("oats-problem-sentence")})].map((p) => p.innerText.replace(/\\s+/g, " ").trim()))`);
      check(JSON.parse(sentences).some((sentence) => / does not run: /.test(sentence)) && JSON.parse(sentences).length <= 6, `${at} a problem is one sentence that says what and why`, sentences);
      const acts = await page.evaluate(`JSON.stringify([...document.querySelectorAll(${q("oats-problem")})].map((row) => row.querySelectorAll("button").length))`);
      check(JSON.parse(acts).every((count) => count === 1), `${at} and each has one act`, acts);
      // Before "Show all N": every automation that failed, needs you or runs, then up to 6 in all; the runs are folded to their heading.
      const rows = await page.evaluate(`JSON.stringify([[...document.querySelectorAll(${q("oats-agents-automation")})].map((r) => r.dataset.state), document.querySelectorAll(${q("oats-agents-run")}).length, (document.querySelector(${q("oats-agents-automations-all")})?.innerText ?? "").trim()])`);
      const [states, runsFolded, all] = JSON.parse(rows);
      const urgent = states.filter((state) => ["failed", "needs-you", "running"].includes(state)).length;
      check(states.length >= 6 && (states.length === 6 || urgent === states.length) && runsFolded === 0 && /^Show all \d+$/.test(all), `${at} a long list shows what is not right and a few more, then "Show all N"; Recent runs is folded to its heading`, rows);
      await page.evaluate(`document.querySelector(${q("oats-agents-automations-all")}).click()`);
      await page.evaluate(`document.querySelector(${q("oats-agents-runs-toggle")}).click()`);
      const opened = await page.evaluate(`document.querySelectorAll(${q("oats-agents-run")}).length`);
      check(opened === 8, `${at} a press on Recent runs opens it: its first 8 rows`, String(opened));
      const row = `document.querySelector('${testId("oats-agents-automation")}[data-id="oats-real/nightly-digest"]')`;
      const digest = await page.evaluate(`JSON.stringify(["open", "when", "for", "last"].map((part) => (${row}?.querySelector('[data-testid="oats-agents-automation-' + part + '"]')?.innerText ?? "").trim()))`);
      const said = JSON.parse(digest);
      check(said[0] === "Nightly digest" && said[1] === "Daily 07:00" && said[2] === "Jonathan" && / · Done$/.test(said[3]), `${at} an automation's row says its name, when it runs in words, for whom and how its last run ended`, digest);
      const listText = await page.evaluate(text("oats-agents-automations"));
      check(!/\*\/\d+|\d+ \d+ \* \*|local\/|oats-real\/|Scheduler|Off here|Not trusted here/.test(listText), `${at} with no cron text, no id and no chip`, listText.slice(0, 200));
      const wide = await page.evaluate(`document.documentElement.scrollWidth <= window.innerWidth + 1 && ${JSON.stringify(SECTIONS)}.flatMap((id) => [...(document.querySelector('[data-testid="' + id + '"]')?.querySelectorAll("*") ?? [])]).every((e) => e.getBoundingClientRect().right <= window.innerWidth + 1)`);
      check(wide === true, `${at} and nothing of the page runs off the screen's width`, String(wide));
      await page.shot(`quiet-${viewport.name}-entry`, { targets: true });
      await page.evaluate(`document.querySelector(${q("oats-agents-problems")}).scrollIntoView({ block: "start" })`);
      await page.shot(`quiet-${viewport.name}-automations`);

      // A row's name opens the automation's own page, under the same strip, and its way back is this page.
      await page.evaluate(`${row}.querySelector(${q("oats-agents-automation-open")}).click()`);
      const detail = await page.until(`location.pathname.includes("/plugins/oats/automations/") && ${visible(testId("oats-automations-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(FIVE("Agents"))} ? now : ""; })()`, 60);
      check(Boolean(detail), `${at} a press on a row's name opens that automation's page, under the same strip with Agents selected`, await page.evaluate(`JSON.stringify([location.pathname, ${TABS}])`));
      await page.shot(`quiet-${viewport.name}-automation`, { targets: true });

      // The window has now read the settings: its next load registers the entry under the setting's name, and still no thread list.
      await page.goto("/plugins/oats/oats");
      await page.until(visible(testId("oats-agents-page")), 60);
      if (!viewport.mobile) {
        const named = await page.until(`${entries(NAME)} > 0 ? "named" : ""`, 30);
        check(named === "named", `${at} from the window's second load on, bb's navigation names the entry "${NAME}"`, await page.evaluate(`JSON.stringify([...document.querySelectorAll("a, button")].filter((e) => !e.closest('[data-testid^="oats-"]')).map((e) => (e.getAttribute("aria-label") ?? e.innerText).trim().slice(0, 30)).filter((text) => text !== "").slice(0, 40))`));
      }
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} and the thread list is bb's own after that load too`);

      // The old routes are this page too: `home`, and `automations` with no row.
      for (const route of ["home", "automations"]) {
        await page.goto(`/plugins/oats/${route}`);
        const same = await page.until(`${visible(testId("oats-agents-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(FIVE("Agents"))} ? now : ""; })()`, 60);
        check(Boolean(same), `${at} the route /${route} is the Agents page`, await page.evaluate(`JSON.stringify([location.pathname, ${TABS}])`));
      }
      // A tab is a route: Souls is the Workspace's page, with the same strip.
      await page.evaluate(`document.querySelector(${q("oats-tab-souls")}).click()`);
      const souls = await page.until(`${visible(testId("oats-souls-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(FIVE("Souls"))} ? now : ""; })()`, 60);
      check(Boolean(souls), `${at} a press on Souls goes to the souls, the same strip over them, Souls selected`, await page.evaluate(`JSON.stringify([location.pathname, ${TABS}])`));
    },
  },
];
