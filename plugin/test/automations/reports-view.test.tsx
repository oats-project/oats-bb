// @vitest-environment jsdom
// Run reports as the Automations page draws them: on a row of a list, on a row's page, the one
// notice when they could not be read, and nothing at all while the setting is empty. The page is
// handed its lists and its reports (Page.tsx reads them: the last tests here go through it).
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { renderSlot } from "@get-bb/plugin-sdk/testing/app";
import { useState } from "react";
import { REPORTS_SETTING_INVALID } from "../../contract/automations";
import type { AutomationKind, RunReport } from "../../contract/automations";
import type { ReportsRead } from "../../app/automations/Reports";
import { View } from "../../app/automations/View";
import type { ListRead } from "../../app/automations/View";
import { NO_REPORTS, REPORT_STATES, reportFor, reportSaid, reportsNotice, reportTime, reportTone } from "../../app/automations/words";
import { DETAIL_WITHHELD } from "../../model/text";
import { handlers, loadApp, resetApp, sidebarThreads } from "../helpers/render";
import type { Contract, Handlers } from "../helpers/render";
import { AT, OATS } from "./handlers";
import { reports, schedules, triggers } from "./fixtures";

afterEach(() => {
  cleanup();
  resetApp();
});

const ready = (list: ListRead["list"]): ListRead => ({ list, loading: false, error: null, readAt: null });
/** Two hours after the recording, as the page's own tests have it. */
const NOW = Date.parse(schedules().scheduler!.lastTick!) + 2 * 3600e3;
const READ: ReportsRead = { runs: reports(), error: null };

function Harness({ kind: first, given }: { kind: AutomationKind; given: ReportsRead | null | undefined }) {
  const [kind, setKind] = useState<AutomationKind>(first);
  const [openId, setOpenId] = useState<string | null>(null);
  return <View kind={kind} onKind={setKind} reads={{ schedule: ready(schedules()), trigger: ready(triggers()) }} gate={null} now={NOW} onRefresh={() => undefined} openId={openId} onOpen={setOpenId} status={null} reports={given} />;
}
function page(given: ReportsRead | null | undefined, kind: AutomationKind = "schedule") {
  const view = render(<Harness kind={kind} given={given} />);
  const row = (id: string) => view.getAllByTestId("oats-automation-row").find((entry) => entry.dataset.id === id)!;
  const open = (id: string) => fireEvent.click(within(row(id)).getByTestId("oats-automation-open"));
  /** A row's report line: [for whom, state, summary], null where the row draws none. */
  const reportOf = (id: string) => {
    const line = within(row(id)).queryByTestId("oats-automation-report");
    if (line === null) return null;
    const part = (testId: string) => within(line).queryByTestId(testId)?.textContent ?? null;
    return [part("oats-automation-report-for"), part("oats-automation-report-state"), part("oats-automation-report-summary")];
  };
  return { ...view, row, open, reportOf };
}

describe("the words of a report", () => {
  it("each state has its word; one that did not end well is marked as a failed run is, one that waits as a warning", () => {
    expect(REPORT_STATES).toEqual({ ok: "Done", failed: "Failed", blocked: "Blocked", waiting: "Needs an answer", unreported: "Ended without a report", running: "Running" });
    expect([reportTone("ok"), reportTone("running")]).toEqual([null, null]);
    expect([reportTone("failed"), reportTone("blocked"), reportTone("unreported")]).toEqual(["bad", "bad", "bad"]);
    expect(reportTone("waiting")).toBe("warn");
    expect([reportFor("Jonathan"), reportFor(null)]).toEqual(["For Jonathan", null]);
  });

  it("a report's age is of its end; of a run that waits, since it waits; else of its start", () => {
    const run = { startedAt: "2026-12-04T09:00:00Z", endedAt: null, outcome: null, waiting: null } as const;
    expect(reportTime(run)).toBe("2026-12-04T09:00:00Z");
    expect(reportTime({ ...run, waiting: { since: "2026-12-04T09:05:00Z", text: "Which?" } })).toBe("2026-12-04T09:05:00Z");
    expect(reportTime({ ...run, endedAt: "2026-12-04T09:10:00Z", outcome: "ok", waiting: { since: "2026-12-04T09:05:00Z", text: "Which?" } })).toBe("2026-12-04T09:10:00Z");
    // What a list says of it in one line: its summary; a run that waits with none says what it asks.
    expect(reportSaid({ ...run, summary: null, waiting: { since: null, text: "Which?" } })).toBe("Which?");
    expect(reportSaid({ ...run, summary: "Half done.", waiting: { since: null, text: "Which?" } })).toBe("Half done.");
    expect(reportSaid({ ...run, summary: null })).toBeNull();
  });
});

describe("a row of a list", () => {
  it("with a report says for whom, the last report's state with its age, and its summary in one line", () => {
    const view = page(READ);
    expect(view.reportOf("oats-real/nightly-digest")).toEqual(["For Jonathan", "Done · 2 h ago", "Digest posted: 12 changes shipped."]);
    // The newest of its three, whatever order they came in: the failed one before it is on the row's page.
    expect(within(view.row("oats-real/nightly-digest")).getAllByTestId("oats-automation-report")).toHaveLength(1);
  });

  it("a report with no owner or no summary says what it has", () => {
    const view = page(READ);
    expect(view.reportOf("local/hourly-check")).toEqual([null, "Blocked · 3 h ago", "Blocked: no access to the billing dashboard."]);
  });

  it("a local row is matched by its bare id; a run that waits is Needs an answer, as a warning, with what it asks", () => {
    const view = page(READ);
    expect(view.reportOf("local/daily-review")).toEqual(["For Marta", "Needs an answer · 2 h ago", "Two pull requests conflict. Which one goes first?"]);
    const state = within(view.row("local/daily-review")).getByTestId("oats-automation-report-state");
    expect([state.dataset.state, state.dataset.tone]).toEqual(["waiting", "warn"]);
    expect(within(state).getByTestId("oats-toned").dataset.tone).toBe("warn");
  });

  it("failed, blocked and ended without a report are marked the way a failed last run is; done and running are not marked", () => {
    const view = page(READ);
    const blocked = within(view.row("local/hourly-check")).getByTestId("oats-automation-report-state");
    expect([blocked.dataset.tone, within(blocked).getByTestId("oats-toned").dataset.tone]).toEqual(["bad", "bad"]);
    // The kernel's own failed last run, on the same row, carries the same mark.
    expect(within(within(view.row("local/hourly-check")).getByTestId("oats-automation-last")).getByTestId("oats-toned").dataset.tone).toBe("bad");
    const done = within(view.row("oats-real/nightly-digest")).getByTestId("oats-automation-report-state");
    expect([done.dataset.tone, within(done).queryByTestId("oats-toned")]).toEqual([undefined, null]);
    view.unmount();
    const triggersPage = page(READ, "trigger");
    expect(triggersPage.reportOf("oats-real/proposal-review")).toEqual(["For Jonathan", "Ended without a report · 2 h ago", null]);
    expect(within(triggersPage.row("oats-real/proposal-review")).getByTestId("oats-automation-report-state").dataset.tone).toBe("bad");
    expect(triggersPage.reportOf("local/pr-triage")).toEqual(["For Ana", "Running · 2 h ago", "Reading the pull request."]);
    expect(within(triggersPage.row("local/pr-triage")).getByTestId("oats-automation-report-state").dataset.tone).toBeUndefined();
  });

  it("a row with no report draws none, and a report of no row (a run by hand, a row that is gone) makes no row", () => {
    const view = page(READ);
    expect(view.reportOf("local/weekly-cleanup")).toBeNull();
    expect(view.reportOf("oats-real/weekly-report")).toBeNull();
    expect(view.getAllByTestId("oats-automation-row")).toHaveLength(11);
    expect(view.getAllByTestId("oats-automation-report")).toHaveLength(3);
    expect(view.container.textContent).not.toContain("A brief a person asked for.");
    expect(view.container.textContent).not.toContain("Its schedule is no longer listed.");
  });

  it("a summary is text, whole in its title, and never a link or markup", () => {
    const hostile: RunReport = { ...reports()[2]!, owner: "<b>Eve</b>", summary: "<img src=x onerror=alert(1)> https://evil.example/x" };
    const view = page({ runs: [hostile], error: null });
    const line = within(view.row("oats-real/nightly-digest")).getByTestId("oats-automation-report");
    expect(view.reportOf("oats-real/nightly-digest")).toEqual(["For <b>Eve</b>", "Done · 2 h ago", "<img src=x onerror=alert(1)> https://evil.example/x"]);
    expect(line.querySelectorAll("a, img, b")).toHaveLength(0);
    expect(within(line).getByTestId("oats-automation-report-summary").getAttribute("title")).toBe("<img src=x onerror=alert(1)> https://evil.example/x");
  });
});

describe("a row's page", () => {
  it("has a Reports card: the row's reports newest first, each with when, its state, for whom, the instance and the summary whole", () => {
    const view = page(READ);
    view.open("oats-real/nightly-digest");
    const card = view.getByTestId("oats-automation-reports");
    expect(card.getAttribute("aria-label")).toBe("Reports");
    const lines = within(card).getAllByTestId("oats-automation-report");
    const read = (line: HTMLElement) => ["time", "oats-automation-report-state", "oats-automation-report-for", "oats-automation-report-instance", "oats-automation-report-summary"].map((part) => (part === "time" ? line.querySelector("time")!.textContent : (within(line).queryByTestId(part)?.textContent ?? null)));
    expect(lines.map(read)).toEqual([
      ["2 h ago", "Done", "For Jonathan", "digest-writer-b", "Digest posted: 12 changes shipped."],
      // An agent's text that looks like a secret is withheld whole, as everywhere.
      ["3 h ago", "Done", "For Jonathan", "digest-writer-c", DETAIL_WITHHELD],
      ["4 h ago", "Failed", "For Ana", "digest-writer-a", "The digest was not posted: the channel refused it."],
    ]);
    expect(lines[0]!.querySelector("time")!.getAttribute("datetime")).toBe("2026-11-21T20:00:00.000Z");
    expect(within(lines[2]!).getByTestId("oats-automation-report-state").dataset.tone).toBe("bad");
  });

  it("a run that waits says what it asks under its state", () => {
    const view = page(READ);
    view.open("local/daily-review");
    const line = within(view.getByTestId("oats-automation-reports")).getByTestId("oats-automation-report");
    expect(within(line).getByTestId("oats-automation-report-state").textContent).toBe("Needs an answer");
    expect(within(line).getByTestId("oats-automation-report-waiting").textContent).toBe("Two pull requests conflict. Which one goes first?");
    expect(within(line).queryByTestId("oats-automation-report-summary")).toBeNull();
  });

  it("with the setting on and no report for the row: No reports yet.", () => {
    const view = page(READ);
    view.open("local/weekly-cleanup");
    const card = view.getByTestId("oats-automation-reports");
    expect(within(card).getByTestId("oats-empty").textContent).toBe("No reports yet.");
    expect(NO_REPORTS).toBe("No reports yet.");
    expect(within(card).queryAllByTestId("oats-automation-report")).toHaveLength(0);
  });

  it("lists the latest 20 and counts the rest", () => {
    const many: RunReport[] = Array.from({ length: 23 }, (_, at) => ({ ...reports()[2]!, runId: `r${at}`, instance: `digest-${at}`, startedAt: new Date(Date.parse("2026-11-21T00:00:00Z") + at * 3600e3).toISOString() }));
    const view = page({ runs: many, error: null });
    view.open("oats-real/nightly-digest");
    const card = view.getByTestId("oats-automation-reports");
    const lines = within(card).getAllByTestId("oats-automation-report");
    expect(lines).toHaveLength(20);
    expect(within(lines[0]!).getByTestId("oats-automation-report-instance").textContent).toBe("digest-22");
    expect(card.textContent).toContain("and 3 more");
  });

  it("the kernel's own cards and history stay as they are beside it", () => {
    const view = page(READ);
    view.open("oats-real/nightly-digest");
    for (const testId of ["oats-automation-where", "oats-automation-from", "oats-automation-identity"]) expect(view.getByTestId(testId)).toBeTruthy();
  });
});

describe("reports that could not be read", () => {
  const FAILED: ReportsRead = { runs: null, error: { code: "OATS_BAD_ANSWER", message: "`oats desk runs` answered a document the plugin cannot read at reportsApi: Invalid input" } };

  it("is one quiet notice in the page's own pattern, the code after the words and the message under Details; the list is as before", () => {
    const view = page(FAILED);
    const notices = view.getAllByTestId("oats-automations-reports-failed");
    expect(notices).toHaveLength(1);
    const notice = within(notices[0]!).getByTestId("oats-notice");
    expect([notice.dataset.tone, notice.getAttribute("role")]).toEqual(["info", "status"]);
    expect(notice.querySelector("h3")!.textContent).toBe("Run reports could not be read");
    expect(notice.textContent).toContain("The schedules and triggers are as read, without their reports.");
    expect(notice.textContent).toContain("OATS_BAD_ANSWER");
    expect(within(notice).getByTestId("oats-notice-details").textContent).toContain("`oats desk runs` answered a document the plugin cannot read");
    expect(within(notice).queryByRole("button")).toBeNull();
    // The rest of the page: every row, none with a report, and no notice of a list that failed.
    expect(view.getAllByTestId("oats-automation-row")).toHaveLength(11);
    expect(view.queryAllByTestId("oats-automation-report")).toHaveLength(0);
    expect(view.queryByTestId("oats-automations-failed")).toBeNull();
  });

  it("on a row's page the notice stands once too, and no card says there are no reports: that is not known", () => {
    const view = page(FAILED);
    view.open("oats-real/nightly-digest");
    expect(view.getAllByTestId("oats-automations-reports-failed")).toHaveLength(1);
    expect(view.queryByTestId("oats-automation-reports")).toBeNull();
  });

  it("reports read before stay on the rows, and the notice says they are the last read", () => {
    const view = page({ runs: reports(), error: FAILED.error });
    expect(view.getByTestId("oats-automations-reports-failed").textContent).toContain("Their reports are the last that were read.");
    expect(view.reportOf("oats-real/nightly-digest")).not.toBeNull();
  });

  it("a setting that is no namespace is said as a settings problem", () => {
    const view = page({ runs: null, error: { code: REPORTS_SETTING_INVALID, message: "The rule, in the server's words." } });
    const notice = view.getByTestId("oats-automations-reports-failed");
    expect(notice.querySelector("h3")!.textContent).toBe("The Run reports setting names no capability");
    expect(notice.textContent).toContain("No run reports are read until the setting is corrected in the OATS plugin's settings, or emptied.");
    expect(within(notice).getByTestId("oats-notice-details").textContent).toContain("The rule, in the server's words.");
    expect(reportsNotice("E_ANYTHING", false).title).toBe("Run reports could not be read");
  });
});

describe("off: the setting is empty", () => {
  it("nothing of reports is drawn: no line on a row, no card on a row's page, no notice", () => {
    for (const given of [null, undefined]) {
      const view = page(given);
      expect(view.queryAllByTestId("oats-automation-report")).toHaveLength(0);
      expect(view.queryByTestId("oats-automations-reports-failed")).toBeNull();
      view.open("oats-real/nightly-digest");
      expect(view.queryByTestId("oats-automation-reports")).toBeNull();
      expect(view.container.textContent).not.toContain("Reports");
      view.unmount();
    }
  });
});

describe("the page reads them with the lists", () => {
  async function slotOf(reported: unknown, subPath = "") {
    const app = await loadApp();
    const panel = app.navPanels.find((candidate) => candidate.id === "automations")!;
    const over = { automations: () => ({ at: AT, hostId: "host_checks", oats: OATS, schedule: { ok: true as const, list: schedules() }, trigger: { ok: true as const, list: triggers() }, ...(reported === undefined ? {} : { reports: reported }) }) } as unknown as Partial<Handlers>;
    return renderSlot<{ subPath: string }, Contract>(panel, { subPath }, { rpc: handlers(over), sidebarThreads: sidebarThreads() });
  }

  it("the reports of the one read are drawn on the rows, with no read of their own", async () => {
    const slot = await slotOf({ ok: true, runs: reports() });
    const rows = await slot.findAllByTestId("oats-automation-row");
    expect(within(rows.find((row) => row.dataset.id === "oats-real/nightly-digest")!).getByTestId("oats-automation-report").textContent).toContain("For Jonathan");
    expect(slot.inspection.rpcCalls.map((call) => call.method)).toEqual(["automations"]);
  });

  it("a row's route shows its Reports card", async () => {
    const slot = await slotOf({ ok: true, runs: reports() }, "schedules/oats-real/nightly-digest");
    expect(within(await slot.findByTestId("oats-automation-reports")).getAllByTestId("oats-automation-report")).toHaveLength(3);
  });

  it("a failed answer is the one notice, over the lists as read", async () => {
    const slot = await slotOf({ ok: false, code: "E_CAPABILITY_UNKNOWN", message: 'no capability provides the command "desk"' });
    expect(await slot.findAllByTestId("oats-automation-row")).toHaveLength(11);
    expect(slot.getAllByTestId("oats-automations-reports-failed")).toHaveLength(1);
    expect(slot.getByTestId("oats-automations-reports-failed").textContent).toContain("E_CAPABILITY_UNKNOWN");
  });

  it("`reports: null`, and an answer with no word of them, draw nothing of reports", async () => {
    for (const reported of [null, undefined]) {
      const slot = await slotOf(reported);
      expect(await slot.findAllByTestId("oats-automation-row")).toHaveLength(11);
      expect(slot.queryAllByTestId("oats-automation-report")).toHaveLength(0);
      expect(slot.queryByTestId("oats-automations-reports-failed")).toBeNull();
      resetApp();
    }
  });
});
