// The Automations page as a bb page: /plugins/oats/automations, with the tab and the open row in
// its route (…/schedules, …/triggers, …/triggers/<id>), so Back and a link both work. It reads
// the two lists through the plugin's server and a trigger's recorded state when its page opens;
// View.tsx draws them.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useBbNavigate, useRpc } from "@get-bb/plugin-sdk/app";
import type { PluginNavPanelProps } from "@get-bb/plugin-sdk/app";
import { NO_AUTOMATIONS } from "../../contract/automations";
import type { AutomationKind, AutomationRow, RunReport, TriggerStatus } from "../../contract/automations";
import { attempt, errorMessage, useRead } from "../store";
import type { Contract, Result } from "../store";
import { HELD_REASON, isUnreadable, Unreadable } from "../roster/unreadable";
import { ownThreadList } from "../mode";
import { Frame } from "../workspace/Workspace";
import { useActs } from "./acts";
import { HereContext } from "./here";
import { PAGE_REREAD_MS, useAutomations } from "./read";
import type { ReportsRead } from "./Reports";
import { KINDS, View } from "./View";
import type { Gate, ListRead } from "./View";
import { capabilitySource, GROUPS, HERE, hereOf, refusalParts, TITLES } from "./words";
import type { FileTarget, Here } from "./words";

export const PATH = "automations";
/** Why a list's acts are held while it is one that could not be read again (the UX standard, Stale). */
export const HELD = "Held until the list can be read again: what each row is now is not known.";
const SEGMENT: Record<AutomationKind, string> = { schedule: "schedules", trigger: "triggers" };

/** The route under the page: which tab, and which row's page is open. */
export function routeOf(subPath: string): { kind: AutomationKind; openId: string | null } {
  let segments: string[];
  try {
    segments = subPath.split("/").filter((segment) => segment !== "").map(decodeURIComponent);
  } catch {
    // An address that does not decode names nothing: the page's start.
    segments = [];
  }
  const kind = KINDS.find((candidate) => SEGMENT[candidate] === segments[0]) ?? "schedule";
  return { kind, openId: segments.length > 1 ? segments.slice(1).join("/") : null };
}
export const subPathOf = (kind: AutomationKind, openId: string | null = null): string => (openId === null ? SEGMENT[kind] : `${SEGMENT[kind]}/${openId}`);

/**
 * Why a list cannot be shown at all though OATS answers: an OATS from before the lists (the server
 * says so), in the Desktop's words. An OATS that cannot be read at all (no `oats`, no deployment,
 * no machine) is the plugin's one notice for that, the sidebar's (app/roster/unreadable.tsx).
 */
export function gateOf(kind: AutomationKind, answer: { code: string; message: string } | null, here: Here = HERE): Gate | null {
  const title = TITLES[kind];
  if (answer === null || answer.code !== NO_AUTOMATIONS) return null;
  return { title: `${title} need OATS 0.29 or later`, detail: `Update OATS to see the workspace's ${title.toLowerCase()} and ${here.on}'s own, and where each one runs.`, code: answer.code };
}

type Lists = Result<"automations">;
type Kept = { list: NonNullable<ListRead["list"]>; at: string };
function listRead(answer: Lists[AutomationKind] | undefined, at: string | undefined, loading: boolean, failure: string | null, kept: Kept | undefined): ListRead {
  const shown = { list: kept?.list, readAt: kept?.at ?? null };
  // The server did not answer, now or at this re-read: its own words, over what was read before.
  if (failure !== null) return { ...shown, loading, error: { code: null, message: failure } };
  if (answer === undefined || at === undefined) return { ...shown, loading, error: null };
  if (answer.ok) return { list: answer.list, readAt: at, loading, error: null };
  // The kernel's refusal, or the plugin's own lack: its message, and its code after it.
  return { ...shown, loading, error: { code: answer.code, message: answer.message } };
}

/** `now`, moving on every half minute so that "in 5 min" and "2 h ago" stay true while the page is open. */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export function AutomationsPage({ subPath }: PluginNavPanelProps) {
  const read = useAutomations(PAGE_REREAD_MS);
  const rpc = useRpc<Contract>();
  const navigate = useBbNavigate();
  const now = useNow();
  const { kind, openId } = routeOf(subPath);

  // A list that was read stays on screen while a later read fails or is under way.
  const kept = useRef<Partial<Record<AutomationKind, Kept>>>({});
  const loading = read.status === "loading";
  const failure = read.status === "error" ? read.error : null;
  const reads = Object.fromEntries(
    KINDS.map((id) => {
      const one = listRead(read.data?.[id], read.data?.at, loading, failure, kept.current[id]);
      if (one.list !== undefined && one.readAt !== null && one.error === null) kept.current[id] = { list: one.list, at: one.readAt };
      return [id, one];
    }),
  ) as Record<AutomationKind, ListRead>;

  // The run reports, read with the lists. null: the setting `reports` is empty (or the server is one from before it), and
  // nothing of them is drawn. Reports that were read stay on the rows while a later read of them fails; the notice says so.
  const keptReports = useRef<readonly RunReport[] | null>(null);
  const answered = read.data?.reports;
  let reports: ReportsRead | null;
  if (read.data === undefined) reports = keptReports.current === null ? null : { runs: keptReports.current, error: null };
  else if (answered === undefined || answered === null) {
    keptReports.current = null;
    reports = null;
  } else if (answered.ok) {
    keptReports.current = answered.runs;
    reports = { runs: answered.runs, error: null };
  } else reports = { runs: keptReports.current, error: { code: answered.code, message: answered.message } };

  // Refresh and Retry: the page says it is reading again from the press until that read settles,
  // whatever it answers (a server that does not answer twice says so twice).
  const [refreshing, setRefreshing] = useState(false);
  const mounted = useRef(true);
  useEffect(() => () => void (mounted.current = false), []);
  // One read at a time, and one more behind it: an act that ends while the lists are being read
  // again (after the act before it) is still read back, whichever render its press belongs to.
  const reading = useRef(false);
  const again = useRef(false);
  const reread = useRef(read.refresh);
  reread.current = read.refresh;
  const refresh = useCallback(() => {
    if (reading.current) {
      again.current = true;
      return;
    }
    reading.current = true;
    setRefreshing(true);
    const run = (): Promise<void> => {
      again.current = false;
      const next = () => (again.current ? run() : undefined);
      return reread.current().then(next, next);
    };
    void run().finally(() => {
      reading.current = false;
      if (mounted.current) setRefreshing(false);
    });
  }, []);
  /** The machine the page is about, by bb's name for it. */
  const machine = read.data?.machine ?? null;
  const here = useMemo(() => hereOf(machine), [machine]);
  const answer = read.data?.[kind];
  const refused = answer !== undefined && !answer.ok ? answer : null;
  // What takes the list's place: an OATS without the lists, or an OATS that cannot be read at all
  // while nothing read before is shown (with a list kept, the notice goes over it and holds its acts).
  const gate = gateOf(kind, refused, here);
  const unreadable = refused !== null && isUnreadable(refused.code) && reads[kind].list === undefined ? refused : null;

  // A trigger's recorded state, read when its page opens and again when the lists are. An answer
  // for a row that is no longer the open one changes nothing. A read that fails is said, over the
  // state read before, with how old that is.
  const [status, setStatus] = useState<{ id: string; value: TriggerStatus | null; readAt: string | null; error: { code: string | null; message: string } | null } | null>(null);
  const [statusRetry, setStatusRetry] = useState(0);
  const asked = useRef(0);
  const at = read.data?.at;
  const call = useRef(rpc);
  useEffect(() => {
    call.current = rpc;
  });
  useEffect(() => {
    // Asked once the lists are here: the server reads a trigger's state only for a trigger they name.
    if (kind !== "trigger" || openId === null || at === undefined) return;
    const ticket = ++asked.current;
    attempt(() => call.current.call("triggerStatus", { id: openId })).then(
      (value) => {
        if (asked.current === ticket) setStatus({ id: openId, value, readAt: new Date().toISOString(), error: null });
      },
      (error: unknown) => {
        if (asked.current !== ticket) return;
        const failure = refusalParts(errorMessage(error));
        setStatus((before) => (before !== null && before.id === openId ? { ...before, error: failure } : { id: openId, value: null, readAt: null, error: failure }));
      },
    );
    return () => {
      asked.current += 1;
    };
  }, [kind, openId, at, statusRetry]);
  const mine = status !== null && status.id === openId ? status : null;

  const hostId = read.data?.hostId ?? null;
  const onOpenFile = useCallback(
    (target: FileTarget) => {
      // Read-only, in bb's own file preview, from the machine that holds the deployment; a member
      // with no clone here opens its web page.
      if (target.kind === "preview") navigate.experimental_openFilePreview({ target: { kind: "host", hostId: target.hostId, path: target.path }, location: null });
      else navigate.openUrl(target.url);
    },
    [navigate],
  );
  // A source's "Open capability" resolves against the Capabilities page's own list: exactly one
  // capability of that name, or the source stays text.
  // It is read only while the page of a trigger on a capability's source is open.
  const sourced = kind === "trigger" && openId !== null && capabilitySource(reads.trigger.list?.rows.find((entry) => entry.id === openId)?.on ?? null) !== null;
  const capabilities = useRead("capabilities", { live: false, enabled: sourced }).data?.capabilities;
  const canOpenCapability = useCallback((name: string) => (capabilities ?? []).filter((capability) => capability.id === name).length === 1, [capabilities]);
  const onOpenCapability = useCallback(() => navigate.toPluginPanel("capabilities"), [navigate]);
  // Where bb's own thread list stays, the lists are on the Agents page (app/agents): this page is one row's own, and its way back leads there.
  const onePage = !ownThreadList();
  const toList = useCallback((of: AutomationKind) => (onePage ? navigate.toPluginPanel("home") : navigate.toPluginPanel(PATH, { subPath: subPathOf(of) })), [onePage, navigate]);
  const onOpen = useCallback((id: string | null) => (id === null ? toList(kind) : navigate.toPluginPanel(PATH, { subPath: subPathOf(kind, id) })), [kind, navigate, toList]);

  const descriptions = read.data?.oats?.features.includes("automation-descriptions") ?? false;
  const list = reads[kind].list;
  const acts = useActs({
    here,
    rpc,
    refresh,
    summaries: descriptions,
    kind,
    open: openId === null ? null : { kind, id: openId },
    // The reason an act that is off carries is the one the roster's acts carry; the notice above the list says why.
    held: { schedule: reads.schedule.error === null ? null : HELD_REASON, trigger: reads.trigger.error === null ? null : HELD_REASON },
    onOpen: (row) => navigate.toPluginPanel(PATH, { subPath: subPathOf(row.kind, row.id) }),
    onOpenFile,
    hostId,
    // The row after the deleted one, else the one before it: the control a person would reach next.
    // Among the rows the list shows (its filter and search applied) when the list is on screen;
    // from a row's own page, in the order the list will show them (its groups, each in the kernel's order).
    neighbourOf: (row) => {
      const drawn = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="oats-automation-row"]')).map((entry) => entry.dataset.id ?? "");
      const shown = drawn.length > 0 ? drawn : GROUPS.flatMap((group) => (reads[row.kind].list?.rows ?? []).filter((entry) => entry.group === group.id)).map((entry) => entry.id);
      const at = shown.indexOf(row.id);
      const besideId = at === -1 ? null : (shown[at + 1] ?? shown[at - 1] ?? null);
      return () => {
        const rows = Array.from(document.querySelectorAll<HTMLElement>('[data-testid="oats-automation-row"]'));
        return (rows.find((entry) => entry.dataset.id === besideId) ?? rows[0])?.querySelector<HTMLElement>('[data-testid="oats-automation-open"]') ?? null;
      };
    },
    onRemoved: (row) => {
      if (openId === row.id) toList(row.kind);
    },
  });

  return (
    <HereContext.Provider value={here}>
    <Frame tab={onePage ? "home" : "automations"} testId="oats-automations-page" gap="gap-4">
      {acts.dialog}
      <View
        rowActs={acts}
        held={reads[kind].error === null ? null : HELD}
        gateNotice={unreadable === null ? null : <Unreadable failure={{ code: unreadable.code, message: unreadable.message }} machine={machine} onRetry={refresh} />}
        rowParts={(row) => acts.rowParts(row, now, list?.host.name ?? null)}
        schedulerAction={acts.schedulerAction}
        result={acts.result}
        reports={reports}
        kind={kind}
        onKind={(next) => navigate.toPluginPanel(PATH, { subPath: subPathOf(next) })}
        reads={reads}
        gate={gate}
        now={now}
        onRefresh={refresh}
        refreshing={refreshing}
        openId={openId}
        onOpen={onOpen}
        status={mine?.value ?? null}
        statusFailure={mine === null || mine.error === null ? null : { ...mine.error, readAt: mine.value === null ? null : mine.readAt, onRetry: () => setStatusRetry((n) => n + 1) }}
        onOpenFile={onOpenFile}
        hostId={hostId}
        canOpenCapability={canOpenCapability}
        onOpenCapability={onOpenCapability}
      />
    </Frame>
    </HereContext.Provider>
  );
}
