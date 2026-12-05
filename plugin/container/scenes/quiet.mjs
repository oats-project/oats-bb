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
const SECTIONS = ["oats-agents-head", "oats-agents-needs", "oats-agents-list", "oats-agents-automations", "oats-agents-runs"];
/** bb's own navigation entries that carry `name` (a link or a button of bb's, on screen). */
const entries = (name) => `[...document.querySelectorAll("a, button")].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('[data-testid^="oats-"]') && ((e.getAttribute("aria-label") ?? "").startsWith(${JSON.stringify(name)}) || e.innerText.trim().startsWith(${JSON.stringify(name)}))).length`;
const NAME = "Agent desk";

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
      bb("plugin", "config", "oats", "unset", "sample");
      bb("plugin", "config", "oats", "set", "threadList", "true");
      pages(ALL_PAGES);
    },
  },
};

export default [
  {
    stage: "quiet",
    name: "the release's default: bb's own thread list, an agent's thread with its line, and ONE entry that opens Agents, the one page of the agents and the automations",
    run: async ({ page, at, viewport, threads, check, setting }) => {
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

      // The page: four figures, then what needs you, the agents, the automations and the runs. No section of problems.
      await page.until(`document.querySelector(${q("oats-agents-runs")}) !== null`, 30);
      const figures = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-figures")}).children].map((cell) => [cell.querySelector("dt").innerText.trim(), cell.querySelector(${q("oats-agents-figure-value")}).innerText.trim(), cell.querySelector(${q("oats-agents-figure-detail")}).innerText.trim()]))`);
      const cells = JSON.parse(figures);
      check(cells.length === 4 && cells.map((cell) => cell[0].toLowerCase()).join("|").replace("needs you", "need you") === "working|need you|runs today|failed" && cells.every((cell) => /^(\d+|—)$/.test(cell[1]) && cell[2] !== ""), `${at} the page starts with four figures: who works, who needs you, the runs of today, what failed, each a number over one line of what it counts`, figures);
      const grid = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-figures")}).children].map((cell) => { const box = cell.getBoundingClientRect(); return [Math.round(box.left), Math.round(box.top)]; }))`);
      const places = JSON.parse(grid);
      const rowsOfFigures = new Set(places.map(([, top]) => top)).size;
      check(viewport.mobile ? rowsOfFigures === 2 : rowsOfFigures === 1, `${at} the figures are ${viewport.mobile ? "two by two on a phone" : "one row of four"}`, grid);
      const order = await page.evaluate(`JSON.stringify(${JSON.stringify(SECTIONS)}.filter((id) => document.querySelector('[data-testid="' + id + '"]') !== null).map((id) => [id, Math.round(document.querySelector('[data-testid="' + id + '"]').getBoundingClientRect().top)]))`);
      const tops = JSON.parse(order);
      check(tops.length >= 4 && tops.every(([, top], index) => index === 0 || top > tops[index - 1][1]) && tops[0][0] === "oats-agents-head" && tops.some(([id]) => id === "oats-agents-list") && tops.some(([id]) => id === "oats-agents-automations") && tops.some(([id]) => id === "oats-agents-runs"), `${at} its sections follow each other in one column: the figures, what needs you, the agents, the automations, the runs`, order);
      const headings = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-page")}).querySelectorAll("h2")].map((h) => h.innerText.replace(/\\s+/g, " ").trim()))`);
      check(/Agents ?\d+/i.test(headings) && /Automations ?\d+/i.test(headings) && /Recent runs ?\d+/i.test(headings) && !/Problems/i.test(headings), `${at} each section's heading is its name and its count, and there is no section of problems`, headings);
      const plain = await page.evaluate(`JSON.stringify([document.querySelectorAll('[data-testid^="oats-problem"]').length, document.querySelector(${q("oats-agents-page")}).querySelectorAll('[aria-haspopup], [role="menu"]').length, [...document.querySelector(${q("oats-agents-page")}).querySelectorAll("button")].filter((b) => ["Open", "⋯"].includes(b.innerText.trim())).length])`);
      check(plain === "[0,0,0]", `${at} no row of problems, no menu on a row, and no button that only says Open`, plain);
      // What is not right is on the row it is about: an automation that cannot run says why under its own name.
      const reasons = await page.evaluate(`JSON.stringify([...document.querySelectorAll(${q("oats-agents-automation-reason")})].map((p) => p.innerText.replace(/\\s+/g, " ").trim().slice(0, 80)))`);
      check(JSON.parse(reasons).some((reason) => /^Does not run: /.test(reason)) && JSON.parse(reasons).every((reason) => /^(Does not run|Did not start|Last run )/.test(reason)), `${at} an automation that is not right says what and why on its own row`, reasons);
      // Before "Show all N": every automation that failed, needs you or runs, then up to 6 in all; the recent runs are open, the newest six.
      const rows = await page.evaluate(`JSON.stringify([[...document.querySelectorAll(${q("oats-agents-automation")})].map((r) => r.dataset.state), document.querySelectorAll(${q("oats-agents-run")}).length, (document.querySelector(${q("oats-agents-automations-all")})?.innerText ?? "").trim()])`);
      const [states, runsShown, all] = JSON.parse(rows);
      const urgent = states.filter((state) => ["failed", "needs-you", "running"].includes(state)).length;
      check(states.length >= 6 && (states.length === 6 || urgent === states.length) && runsShown === 6 && /^Show all \d+$/.test(all), `${at} a long list shows what is not right and a few more, then "Show all N"; Recent runs is open on its newest 6`, rows);
      // Every row opens what it is about: the whole row is the press, and its name the link.
      const opens = await page.evaluate(`JSON.stringify(["oats-agents-agent", "oats-agents-automation", "oats-agents-run", "oats-needs-card"].map((id) => { const all = [...document.querySelectorAll('[data-testid="' + id + '"]')]; return [id, all.length, all.filter((row) => row.hasAttribute("data-opens") && getComputedStyle(row).cursor === "pointer").length]; }))`);
      check(JSON.parse(opens).every(([, n, opening]) => n > 0 && n === opening), `${at} every row of an agent, an automation, a run and a question opens with a press anywhere on it`, opens);
      await page.evaluate(`document.querySelector(${q("oats-agents-automations-all")}).click()`);
      const row = `document.querySelector('${testId("oats-agents-automation")}[data-id="oats-real/nightly-digest"]')`;
      const digest = await page.evaluate(`JSON.stringify(["open", "when", "for", "last"].map((part) => (${row}?.querySelector('[data-testid="oats-agents-automation-' + part + '"]')?.innerText ?? "").trim()))`);
      const said = JSON.parse(digest);
      check(said[0] === "Nightly digest" && said[1] === "Daily 07:00" && said[2] === "Jonathan" && / · Done$/.test(said[3]), `${at} an automation's row says its name, when it runs in words, for whom and how its last run ended`, digest);
      // Its last runs are small marks before that, oldest first; its acts are plain buttons on the row.
      const strip = await page.evaluate(`JSON.stringify([[...${row}.querySelectorAll(${q("oats-agents-automation-run-mark")})].map((mark) => [mark.dataset.state, Math.round(mark.getBoundingClientRect().width)]), ${row}.querySelector(${q("oats-agents-automation-runs")})?.getAttribute("aria-label") ?? "", [...${row}.querySelectorAll(${JSON.stringify(`${testId("oats-agents-automation-acts")} button`)})].map((button) => button.innerText.trim())])`);
      const [marks, stripSays, rowActs] = JSON.parse(strip);
      check(marks.length === 3 && marks.map(([state]) => state).join() === "failed,ok,ok" && marks.every(([, width]) => width >= 5 && width <= 8) && /^Last 3 runs, oldest first: Failed, Done, Done$/.test(stripSays), `${at} and its last runs as small marks, oldest first, said in words for a screen reader`, strip);
      check(rowActs.join() === "Run now,Turn off", `${at} and its acts are plain buttons on the row: Run now, Turn off`, strip);
      const listText = await page.evaluate(text("oats-agents-automations"));
      check(!/\*\/\d+|\d+ \d+ \* \*|local\/|oats-real\/|Scheduler|Off here|Not trusted here/.test(listText), `${at} with no cron text, no id and no chip`, listText.slice(0, 200));
      const wide = await page.evaluate(`document.documentElement.scrollWidth <= window.innerWidth + 1 && ${JSON.stringify(SECTIONS)}.flatMap((id) => [...(document.querySelector('[data-testid="' + id + '"]')?.querySelectorAll("*") ?? [])]).every((e) => e.getBoundingClientRect().right <= window.innerWidth + 1)`);
      check(wide === true, `${at} and nothing of the page runs off the screen's width`, String(wide));
      await page.evaluate(`document.querySelector(${q("oats-agents-page")}).scrollIntoView({ block: "start" })`);
      await page.shot(`quiet-${viewport.name}-entry`, { targets: true });
      await page.evaluate(`document.querySelector(${q("oats-agents-automations")}).scrollIntoView({ block: "start" })`);
      await page.shot(`quiet-${viewport.name}-automations`);

      // A press anywhere on an agent's row opens its thread.
      await page.evaluate(`document.querySelector(${q("oats-agents-agent")}).querySelector(${q("oats-agents-facts")}).click()`);
      const thread = await page.until(`/\\/threads\\//.test(location.pathname) ? location.pathname : ""`, 30);
      check(Boolean(thread), `${at} a press on an agent's row (not on its name) opens its thread`, await page.evaluate("location.pathname"));
      await page.goto("/plugins/oats/oats");
      await page.until(`${visible(testId("oats-agents-page"))} && document.querySelector(${q("oats-agents-automations-all")}) !== null`, 60);
      await page.evaluate(`document.querySelector(${q("oats-agents-automations-all")}).click()`);

      // A press anywhere on an automation's row opens the automation's own page, under the same strip, and its way back is this page.
      await page.evaluate(`${row}.querySelector(${q("oats-agents-automation-when")}).click()`);
      const detail = await page.until(`location.pathname.includes("/plugins/oats/automations/") && ${visible(testId("oats-automations-page"))} && (() => { const now = ${TABS}; return now === ${JSON.stringify(FIVE("Agents"))} ? now : ""; })()`, 60);
      check(Boolean(detail), `${at} a press on an automation's row opens that automation's page, under the same strip with Agents selected`, await page.evaluate(`JSON.stringify([location.pathname, ${TABS}])`));
      await page.shot(`quiet-${viewport.name}-automation`, { targets: true });

      // The setting `sample`: the workspace's own sample (the capability the setting `reports` names answers one), under
      // one line that says so; an agent's row opens the sample's own view of it, with its messages; nothing there acts.
      setting("sample", "true");
      await page.goto("/plugins/oats/oats");
      const sampleLine = await page.until(`(() => { const now = ${text("oats-agents-sample")}; return now === "Sample data of this workspace" ? now : ""; })()`, 60);
      check(sampleLine === "Sample data of this workspace", `${at} with the setting sample on, the page draws the workspace's own sample, and says so`, await page.evaluate(text("oats-agents-sample")));
      const sampled = await page.evaluate(`JSON.stringify([[...document.querySelectorAll(${q("oats-agents-automation-open")})].map((name) => name.innerText.trim()), [...document.querySelector(${q("oats-agents-page")}).querySelectorAll(${JSON.stringify(`${testId("oats-agents-automation-acts")} button`)})].every((button) => button.disabled)])`);
      check(JSON.parse(sampled)[0].includes("Weekly desk brief") && JSON.parse(sampled)[1] === true, `${at} its automations are the sample's, and their acts are off`, sampled);
      await page.shot(`quiet-${viewport.name}-sample`);
      await page.evaluate(`document.querySelector(${q("oats-needs-card")}).querySelector(${q("oats-needs-question")}).click()`);
      const agentView = await page.until(`${visible(testId("oats-sample-agent"))} && document.querySelectorAll(${q("oats-sample-message")}).length > 0 ? location.pathname : ""`, 30);
      check(Boolean(agentView) && /sample\/agent\//.test(String(agentView)), `${at} a press on a sample agent's row opens the sample's view of it`, await page.evaluate("location.pathname"));
      const messages = await page.evaluate(`JSON.stringify([${text("oats-sample-title")}, [...document.querySelectorAll(${q("oats-sample-message")})].map((message) => message.dataset.kind), ${text("oats-sample-no-acts")}, document.querySelector(${q("oats-sample-agent")}).querySelectorAll("textarea, input").length, document.documentElement.scrollWidth <= window.innerWidth + 1])`);
      const [title, kinds, noActs, fields, fits] = JSON.parse(messages);
      check(title === "Desk brief writer" && kinds.join() === "task,note,question" && noActs === "Sample data: nothing here is sent or run." && fields === 0 && fits === true, `${at} with its messages in their order (the task, a note, the question it asks), and nothing to send`, messages);
      await page.shot(`quiet-${viewport.name}-sample-agent`);
      await page.evaluate(`document.querySelector(${q("oats-sample-back")}).click()`);
      const back = await page.until(`${visible(testId("oats-agents-figures"))} ? "back" : ""`, 30);
      check(back === "back", `${at} and its way back is the page`, await page.evaluate("location.pathname"));
      setting("sample", null);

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
