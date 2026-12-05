// The release's default, as a fresh install shows it: the plugin's settings `pages` and
// `threadList` left as installed (unset), in a window that never read `threadList` as on.
// bb's own thread list stays; the plugin has ONE entry in bb's navigation, which opens Agents ›
// Running under two top tabs (Agents, Setup), each with its sub-navigation (Agents: Running,
// Automations; Setup: Souls, Capabilities, Teams, Machines); and the entry is named by the setting
// `title` from the second load of the window on.
import { testId, visible } from "../browser.mjs";

const q = (id) => JSON.stringify(testId(id));
const stripOf = (id) => `[...document.querySelector(${q(id)})?.querySelectorAll('[role="tab"]') ?? []].map((tab) => [tab.innerText.replace(/\\s+\\d+$/, "").replace(/\\s+/g, " ").trim(), tab.getAttribute("aria-selected")])`;
/** The navigation as it is drawn: the two top tabs, then the sub-navigation under the selected one. */
const NAV = `JSON.stringify([${stripOf("oats-tabs")}, ${stripOf("oats-subtabs")}])`;
const SUBS = { Agents: ["Running", "Automations"], Setup: ["Souls", "Capabilities", "Teams", "Machines"] };
const nav = (top, sub) => JSON.stringify([["Agents", "Setup"].map((label) => [label, String(label === top)]), SUBS[top].map((label) => [label, String(label === sub)])]);
const navIs = (top, sub) => `(() => { const now = ${NAV}; return now === ${JSON.stringify(nav(top, sub))} ? now : ""; })()`;
const text = (id) => `(document.querySelector(${q(id)})?.innerText ?? "").replace(/\\s+/g, " ").trim()`;
const RUNNING = ["oats-agents-head", "oats-agents-needs", "oats-agents-running", "oats-agents-rest"];
const AUTOMATIONS = ["oats-agents-automations", "oats-agents-runs"];
const topsOf = (ids) => `JSON.stringify(${JSON.stringify(ids)}.filter((id) => document.querySelector('[data-testid="' + id + '"]') !== null).map((id) => [id, Math.round(document.querySelector('[data-testid="' + id + '"]').getBoundingClientRect().top)]))`;
const fitsWidth = (ids) => `document.documentElement.scrollWidth <= window.innerWidth + 1 && ${JSON.stringify(ids)}.flatMap((id) => [...(document.querySelector('[data-testid="' + id + '"]')?.querySelectorAll("*") ?? [])]).every((e) => e.classList.contains("sr-only") || e.getBoundingClientRect().right <= window.innerWidth + 1)`;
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
    name: "the release's default: bb's own thread list, an agent's thread with its line, and ONE entry: two top tabs, Agents (Running, Automations) and Setup",
    run: async ({ page, at, viewport, threads, check, setting }) => {
      const mockups = threads.get("thr_mockups");
      await page.goto(`/projects/${mockups.projectId}/threads/${mockups.id}`);
      // The plugin is drawn (the agent's line under its thread's header), and the sidebar is not the plugin's.
      const line = await page.until(`${visible(testId("oats-identity-row"))} && document.querySelector(${q("oats-status-line")}) !== null`, 60);
      check(Boolean(line), `${at} an OATS agent's thread carries its line under the header`, await page.evaluate("document.body.innerText.slice(0, 300)"));
      const own = await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`);
      check(own === false, `${at} the thread list is bb's own: the plugin draws none`, String(own));
      if (!viewport.mobile) await page.shot(`quiet-${viewport.name}-thread`, { targets: true });

      // The entry's route: Agents › Running, under two top tabs and their sub-navigation.
      await page.goto("/plugins/oats/oats");
      const first = await page.until(`${visible(testId("oats-agents-page"))} && document.querySelector(${q("oats-agents-running")}) !== null && ${navIs("Agents", "Running")}`, 60);
      check(Boolean(first), `${at} the entry opens Agents › Running: two top tabs (Agents, Setup), and under Agents: Running, Automations`, await page.evaluate(NAV));
      const label = await page.until(`(() => { const now = document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label") ?? ""; return now === ${JSON.stringify(NAME)} ? now : ""; })()`, 30);
      check(label === NAME, `${at} the top tabs are named by the setting title, at once`, String(label ?? (await page.evaluate(`document.querySelector(${q("oats-tabs")})?.getAttribute("aria-label")`))));
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} beside the plugin's page the thread list is still bb's own`);
      // Large quiet words over small plain ones, the sub-navigation right under the top tabs, on one line; exactly two levels.
      const levels = await page.evaluate(`JSON.stringify((() => { const size = (id) => parseFloat(getComputedStyle(document.querySelector('[data-testid="' + id + '"]')).fontSize); const box = (id) => document.querySelector('[data-testid="' + id + '"]').getBoundingClientRect(); const subs = [...document.querySelector(${q("oats-subtabs")}).querySelectorAll('[role="tab"]')].map((tab) => Math.round(tab.getBoundingClientRect().top)); return [size("oats-tab-agents"), size("oats-tab-home"), Math.round(box("oats-subtabs").top - box("oats-tabs").bottom), new Set(subs).size, document.querySelector(${q("oats-agents-page")}).querySelectorAll('[role="tablist"]').length, document.querySelector(${q("oats-tabs")}).innerText.replace(/\\s+/g, " ").trim()]; })())`);
      const [topSize, subSize, between, subLines, levelsDrawn, topWords] = JSON.parse(levels);
      check(topSize >= subSize + 4 && between >= 0 && between <= 24 && subLines === 1 && levelsDrawn === 2 && topWords === "Agents Setup", `${at} the top tabs are large words with no count, the sub-navigation small ones on one line right under them, and there are two levels`, levels);

      // Running: four figures, then what needs you, who runs, and the other agents. No automations here, and no section of problems.
      await page.until(`document.querySelector(${q("oats-agents-figures")}) !== null && document.querySelector(${q("oats-agents-figure-open")}) !== null`, 30);
      const figures = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-figures")}).children].map((cell) => [cell.querySelector("dt").innerText.trim(), cell.querySelector(${q("oats-agents-figure-value")}).innerText.trim(), cell.querySelector(${q("oats-agents-figure-detail")}).innerText.trim()]))`);
      const cells = JSON.parse(figures);
      check(cells.length === 4 && cells.map((cell) => cell[0].toLowerCase()).join("|").replace("needs you", "need you") === "running|need you|runs today|failed" && cells.every((cell) => /^(\d+|—)$/.test(cell[1]) && cell[2] !== ""), `${at} Running starts with four figures: who runs, who needs you, the runs of today, what failed, each a number over one line of what it counts`, figures);
      const grid = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-figures")}).children].map((cell) => { const box = cell.getBoundingClientRect(); return [Math.round(box.left), Math.round(box.top)]; }))`);
      const places = JSON.parse(grid);
      const rowsOfFigures = new Set(places.map(([, top]) => top)).size;
      check(viewport.mobile ? rowsOfFigures === 2 : rowsOfFigures === 1, `${at} the figures are ${viewport.mobile ? "two by two on a phone" : "one row of four"}`, grid);
      const order = await page.evaluate(topsOf(RUNNING));
      const tops = JSON.parse(order);
      check(tops.length >= 3 && tops.every(([, top], index) => index === 0 || top > tops[index - 1][1]) && tops[0][0] === "oats-agents-head" && tops.some(([id]) => id === "oats-agents-running") && (await page.evaluate(`${JSON.stringify(AUTOMATIONS)}.every((id) => document.querySelector('[data-testid="' + id + '"]') === null)`)) === true, `${at} its sections follow each other in one column: the figures, what needs you, who runs, the other agents; the automations are not on it`, order);
      const headings = await page.evaluate(`JSON.stringify([...document.querySelector(${q("oats-agents-page")}).querySelectorAll("h2")].map((h) => h.innerText.replace(/\\s+/g, " ").trim()))`);
      check(/Running ?\d+/i.test(headings) && !/Automations|Recent runs|Problems/i.test(headings), `${at} each section's heading is its name and its count, and there is no section of problems`, headings);
      const plain = await page.evaluate(`JSON.stringify([document.querySelectorAll('[data-testid^="oats-problem"]').length, document.querySelector(${q("oats-agents-page")}).querySelectorAll('[aria-haspopup], [role="menu"]').length, [...document.querySelector(${q("oats-agents-page")}).querySelectorAll("button")].filter((b) => ["Open", "⋯"].includes(b.innerText.trim())).length, document.querySelectorAll('[data-testid="oats-agents-for"], [data-testid="oats-needs-for"], [data-testid="oats-agents-run-for"]').length])`);
      check(plain === "[0,0,0,0]", `${at} no row of problems, no menu on a row, no button that only says Open, and no "for <person>" beside a name`, plain);
      // The agents at rest are one press away: counted in their section's heading, and unfolded in place.
      const folded = await page.evaluate(`JSON.stringify((() => { const rest = document.querySelector(${q("oats-agents-rest")}); const fold = rest?.querySelector(${q("oats-agents-idle")}); if (!fold) return null; const before = rest.querySelectorAll(${q("oats-agents-agent")}).length; const says = fold.innerText.trim(); fold.click(); return [before, says]; })())`);
      if (folded !== "null") {
        const [before, says] = JSON.parse(folded);
        const idle = Number(/^Show (\d+) idle$/.exec(says)?.[1] ?? NaN);
        const after = await page.until(`(() => { const rest = document.querySelector(${q("oats-agents-rest")}); const n = rest.querySelectorAll(${q("oats-agents-agent")}).length; return n === ${before} + ${Number.isFinite(idle) ? idle : -1} && rest.querySelector(${q("oats-agents-idle")}).innerText.trim() === "Hide idle" ? String(n) : ""; })()`, 15);
        check(Boolean(after), `${at} the agents at rest are folded behind "Show N idle", and a press lists them in place`, `${folded} -> ${after}`);
      }
      // Every row opens what it is about: the whole row is the press, and its name the link.
      const opens = await page.evaluate(`JSON.stringify(["oats-agents-agent", "oats-needs-card"].map((id) => { const all = [...document.querySelectorAll('[data-testid="' + id + '"]')]; return [id, all.length, all.filter((row) => row.hasAttribute("data-opens") && getComputedStyle(row).cursor === "pointer").length]; }))`);
      check(JSON.parse(opens).every(([, n, opening]) => n > 0 && n === opening), `${at} every row of an agent and of a question opens with a press anywhere on it`, opens);
      const wideRunning = await page.evaluate(fitsWidth(RUNNING));
      check(wideRunning === true, `${at} and nothing of Running runs off the screen's width`, String(wideRunning));
      await page.evaluate(`document.querySelector(${q("oats-agents-page")}).scrollIntoView({ block: "start" })`);
      await page.shot(`quiet-${viewport.name}-entry`, { targets: true });

      // A press anywhere on an agent's row opens its thread.
      await page.evaluate(`document.querySelector(${q("oats-agents-agent")}).querySelector(${q("oats-agents-facts")}).click()`);
      const thread = await page.until(`/\\/threads\\//.test(location.pathname) ? location.pathname : ""`, 30);
      check(Boolean(thread), `${at} a press on an agent's row (not on its name) opens its thread`, await page.evaluate("location.pathname"));
      await page.goto("/plugins/oats/oats");
      await page.until(`${visible(testId("oats-agents-page"))} && document.querySelector(${q("oats-tab-automations")}) !== null`, 60);

      // Agents › Automations is a route of its own: the sub-tab leads there. The automations, all of them, then the recent runs.
      await page.evaluate(`document.querySelector(${q("oats-tab-automations")}).click()`);
      const list = await page.until(`location.pathname.endsWith("/plugins/oats/automations") && document.querySelector(${q("oats-agents-automations")}) !== null && document.querySelector(${q("oats-agents-runs")}) !== null && ${navIs("Agents", "Automations")}`, 60);
      check(Boolean(list), `${at} the sub-tab Automations is a route of its own, /automations, with Agents › Automations selected`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
      const listOrder = await page.evaluate(topsOf([...RUNNING, "oats-agents-figures", ...AUTOMATIONS]));
      check(listOrder === JSON.stringify(JSON.parse(listOrder).filter(([id]) => AUTOMATIONS.includes(id))) && JSON.parse(listOrder).length === 2 && JSON.parse(listOrder)[0][1] < JSON.parse(listOrder)[1][1], `${at} it holds the automations and then the recent runs, and nothing of the agents`, listOrder);
      // What is not right is on the row it is about: an automation that cannot run says why under its own name.
      const reasons = await page.evaluate(`JSON.stringify([...document.querySelectorAll(${q("oats-agents-automation-reason")})].map((p) => p.innerText.replace(/\\s+/g, " ").trim().slice(0, 80)))`);
      check(JSON.parse(reasons).some((reason) => /^Does not run: /.test(reason)) && JSON.parse(reasons).every((reason) => /^(Does not run|Did not start|Last run )/.test(reason)), `${at} an automation that is not right says what and why on its own row`, reasons);
      // The list is whole (its heading's count is its rows, none behind "Show all"); the recent runs are open, the newest six.
      const rows = await page.evaluate(`JSON.stringify([document.querySelectorAll(${q("oats-agents-automation")}).length, Number((document.querySelector(${q("oats-agents-automations")}).querySelector("h2").innerText.match(/\\d+/) ?? ["-1"])[0]), document.querySelector(${q("oats-agents-automations-all")}) === null, document.querySelectorAll(${q("oats-agents-run")}).length, (document.querySelector(${q("oats-agents-runs-all")})?.innerText ?? "").trim()])`);
      const [drawn, counted, noMore, runsShown, allRuns] = JSON.parse(rows);
      check(drawn > 6 && drawn === counted && noMore === true && runsShown === 6 && /^Show all \d+$/.test(allRuns), `${at} every automation is listed (none behind "Show all"); Recent runs is open on its newest 6`, rows);
      const opensList = await page.evaluate(`JSON.stringify(["oats-agents-automation", "oats-agents-run"].map((id) => { const all = [...document.querySelectorAll('[data-testid="' + id + '"]')]; return [id, all.length, all.filter((row) => row.hasAttribute("data-opens") && getComputedStyle(row).cursor === "pointer").length]; }))`);
      check(JSON.parse(opensList).every(([, n, opening]) => n > 0 && n === opening), `${at} every row of an automation and of a run opens with a press anywhere on it`, opensList);
      const row = `document.querySelector('${testId("oats-agents-automation")}[data-id="oats-real/nightly-digest"]')`;
      const digest = await page.evaluate(`JSON.stringify([...["open", "when", "last"].map((part) => (${row}?.querySelector('[data-testid="oats-agents-automation-' + part + '"]')?.innerText ?? "").trim()), ${row}?.querySelector(${q("oats-agents-automation-owner")})?.getAttribute("title") ?? "", [...(${row}?.querySelector(${q("oats-agents-automation-owner")})?.childNodes ?? [])].filter((node) => node.nodeType === 3).map((node) => node.textContent).join("").trim()])`);
      const said = JSON.parse(digest);
      check(said[0] === "Nightly digest" && said[1] === "Daily 07:00" && / · Done$/.test(said[2]), `${at} an automation's row says its name, when it runs in words and how its last run ended`, digest);
      check(said[3] === "Owner: Jonathan" && said[4] === "Jonathan", `${at} and its owner as a quiet value in its own place, whose title says what it is: never "for <person>"`, digest);
      // A run's owner stands in the same kind of place: a cell at the row's end, with the same title.
      const runOwners = await page.evaluate(`JSON.stringify([...document.querySelectorAll(${q("oats-agents-run-owner")})].filter((cell) => cell.dataset.owner !== "").map((cell) => [cell.dataset.owner, cell.getAttribute("title"), cell.parentElement.lastElementChild === cell]))`);
      check(JSON.parse(runOwners).length > 0 && JSON.parse(runOwners).every(([who, title, last]) => title === "Owner: " + who && last === true), `${at} a run's owner is the last cell of its row, titled "Owner: <person>"`, runOwners);
      // Its last runs are small marks before that, oldest first; its acts are plain buttons on the row.
      const strip = await page.evaluate(`JSON.stringify([[...${row}.querySelectorAll(${q("oats-agents-automation-run-mark")})].map((mark) => [mark.dataset.state, Math.round(mark.getBoundingClientRect().width)]), ${row}.querySelector(${q("oats-agents-automation-runs")})?.getAttribute("aria-label") ?? "", [...${row}.querySelectorAll(${JSON.stringify(`${testId("oats-agents-automation-acts")} button`)})].map((button) => button.innerText.trim())])`);
      const [marks, stripSays, rowActs] = JSON.parse(strip);
      check(marks.length === 3 && marks.map(([state]) => state).join() === "failed,ok,ok" && marks.every(([, width]) => width >= 5 && width <= 8) && /^Last 3 runs, oldest first: Failed, Done, Done$/.test(stripSays), `${at} and its last runs as small marks, oldest first, said in words for a screen reader`, strip);
      check(rowActs.join() === "Run now,Turn off", `${at} and its acts are plain buttons on the row: Run now, Turn off`, strip);
      const listText = await page.evaluate(text("oats-agents-automations"));
      check(!/\*\/\d+|\d+ \d+ \* \*|local\/|oats-real\/|Scheduler|Off here|Not trusted here/.test(listText), `${at} with no cron text, no id and no chip`, listText.slice(0, 200));
      const wide = await page.evaluate(fitsWidth(AUTOMATIONS));
      check(wide === true, `${at} and nothing of Automations runs off the screen's width`, String(wide));
      await page.evaluate(`document.querySelector(${q("oats-agents-page")}).scrollIntoView({ block: "start" })`);
      await page.shot(`quiet-${viewport.name}-automations`, { targets: true });

      // A press anywhere on an automation's row opens the automation's own page, with Agents › Automations still selected, and its way back is that view.
      await page.evaluate(`${row}.querySelector(${q("oats-agents-automation-when")}).click()`);
      const detail = await page.until(`location.pathname.includes("/plugins/oats/automations/") && ${visible(testId("oats-automations-page"))} && ${navIs("Agents", "Automations")}`, 60);
      check(Boolean(detail), `${at} a press on an automation's row opens that automation's page, with Agents › Automations selected`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
      await page.shot(`quiet-${viewport.name}-automation`, { targets: true });
      await page.evaluate(`document.querySelector(${q("oats-automation-back")}).click()`);
      const backToList = await page.until(`location.pathname.endsWith("/plugins/oats/automations") && document.querySelector(${q("oats-agents-automations")}) !== null ? "back" : ""`, 30);
      check(backToList === "back", `${at} and its Back leads to the Automations view`, await page.evaluate("location.pathname"));

      // The setting `sample`: the workspace's own sample (the capability the setting `reports` names answers one), under
      // one line that says so, in the same two views; an agent's row opens the sample's own view of it; nothing there acts.
      setting("sample", "true");
      await page.goto("/plugins/oats/automations");
      const sampleLine = await page.until(`(() => { const now = ${text("oats-agents-sample")}; return now === "Sample data of this workspace" ? now : ""; })()`, 60);
      check(sampleLine === "Sample data of this workspace", `${at} with the setting sample on, the page draws the workspace's own sample, and says so`, await page.evaluate(text("oats-agents-sample")));
      const sampled = await page.evaluate(`JSON.stringify([[...document.querySelectorAll(${q("oats-agents-automation-open")})].map((name) => name.innerText.trim()), [...document.querySelector(${q("oats-agents-page")}).querySelectorAll(${JSON.stringify(`${testId("oats-agents-automation-acts")} button`)})].every((button) => button.disabled), ${NAV}])`);
      check(JSON.parse(sampled)[0].includes("Weekly desk brief") && JSON.parse(sampled)[1] === true && JSON.parse(sampled)[2] === nav("Agents", "Automations"), `${at} its automations are the sample's, under Agents › Automations, and their acts are off`, sampled);
      await page.shot(`quiet-${viewport.name}-sample-automations`);
      await page.evaluate(`document.querySelector(${q("oats-tab-home")}).click()`);
      const sampleRunning = await page.until(`document.querySelector(${q("oats-needs-card")}) !== null && ${text("oats-agents-sample")} === "Sample data of this workspace" && ${navIs("Agents", "Running")}`, 60);
      check(Boolean(sampleRunning), `${at} and its agents are under Agents › Running`, await page.evaluate(NAV));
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
      check(back === "back", `${at} and its way back is Running`, await page.evaluate("location.pathname"));
      setting("sample", null);

      // The window has now read the settings: its next load registers the entry under the setting's name, and still no thread list.
      await page.goto("/plugins/oats/oats");
      await page.until(visible(testId("oats-agents-page")), 60);
      if (!viewport.mobile) {
        const named = await page.until(`${entries(NAME)} > 0 ? "named" : ""`, 30);
        check(named === "named", `${at} from the window's second load on, bb's navigation names the entry "${NAME}"`, await page.evaluate(`JSON.stringify([...document.querySelectorAll("a, button")].filter((e) => !e.closest('[data-testid^="oats-"]')).map((e) => (e.getAttribute("aria-label") ?? e.innerText).trim().slice(0, 30)).filter((text) => text !== "").slice(0, 40))`));
      }
      check((await page.evaluate(`document.querySelector(${q("oats-sidebar")}) !== null`)) === false, `${at} and the thread list is bb's own after that load too`);

      // The routes of the two views: `home` is Running, `automations` (with no row) is Automations.
      for (const [route, view, section] of [["home", "Running", "oats-agents-running"], ["automations", "Automations", "oats-agents-automations"]]) {
        await page.goto(`/plugins/oats/${route}`);
        const same = await page.until(`${visible(testId("oats-agents-page"))} && document.querySelector(${q(section)}) !== null && ${navIs("Agents", view)}`, 60);
        check(Boolean(same), `${at} the route /${route} is Agents › ${view}`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
      }
      // Setup is the other top tab: it opens its first page, Souls, under its own sub-navigation; each of those is a route.
      await page.evaluate(`document.querySelector(${q("oats-tab-setup")}).click()`);
      const souls = await page.until(`${visible(testId("oats-souls-page"))} && ${navIs("Setup", "Souls")}`, 60);
      check(Boolean(souls), `${at} a press on Setup goes to the souls: Setup selected, and under it Souls, Capabilities, Teams, Machines`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
      await page.until(`document.querySelector(${q("oats-soul-row")}) !== null || document.querySelector(${q("oats-souls-page")}).innerText.length > 200`, 30);
      // The selected item of each level is underlined: a drawn hairline under it, and none under the others at rest.
      const lines = JSON.parse(await page.evaluate(`JSON.stringify(["oats-tabs", "oats-subtabs"].map((strip) => [...document.querySelectorAll('[data-testid="' + strip + '"] [role="tab"]')].map((tab) => { const style = getComputedStyle(tab); return [tab.getAttribute("aria-selected"), parseFloat(style.borderBottomWidth) > 0 && !/, 0\\)$|transparent/.test(style.borderBottomColor)]; })))`));
      check(lines.every((strip) => strip.length > 1 && strip.every(([selected, drawn]) => (selected === "true") === drawn)), `${at} the selected top tab and the selected sub-tab are underlined, the others are not`, JSON.stringify(lines));
      await page.shot(`quiet-${viewport.name}-setup`, { targets: true });
      await page.evaluate(`document.querySelector(${q("oats-tab-machines")}).click()`);
      const machines = await page.until(`${visible(testId("oats-machines-page"))} && ${navIs("Setup", "Machines")}`, 60);
      check(Boolean(machines), `${at} a press on Machines goes to the machines, Setup › Machines selected`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
      await page.evaluate(`document.querySelector(${q("oats-tab-agents")}).click()`);
      const again = await page.until(`${visible(testId("oats-agents-page"))} && ${navIs("Agents", "Running")}`, 60);
      check(Boolean(again), `${at} and a press on Agents goes back to Agents › Running`, await page.evaluate(`JSON.stringify([location.pathname, ${NAV}])`));
    },
  },
];
