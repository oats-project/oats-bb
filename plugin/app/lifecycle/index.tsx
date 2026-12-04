// The lifecycle's slots: Stop, Start, Restart and Retire in every thread's menu, as commands of
// bb's palette with a shortcut each (rebound in bb's Keyboard settings), as buttons another
// feature places (`AgentActs`), and the overlay that draws their dialogs. Every way in opens the
// act's dialog: nothing runs on one press.
import { ownThreadList, useRememberSettings } from "../mode";
import { useEffect, useState } from "react";
import { useRpc } from "@get-bb/plugin-sdk/app";
import type { PluginAppBuilder, PluginCommandRegistration, PluginCommandShortcut, PluginThreadAction, PluginThreadActionItemInput } from "@get-bb/plugin-sdk/app";
import type { Agent, AgentState, BbThread, Node } from "../../model/types";
import { rest } from "../../model/rest";
import { recordedStopped, state } from "../../model/view";
import { useOats } from "../oats";
import { onWindowReset } from "../store";
import type { Contract } from "../store";
import { READING, readingNow, useActed, useReading } from "../roster/reading";
import { failureWords } from "../roster/unreadable";
import type { Oats } from "../oats";
import { Button } from "../ui";
import { ActsOverlay, openAct, useActsBusy } from "./acts";
import { lookForLeft } from "./left";
import { notify } from "../ui";
import { agentName, STATE } from "../ui/words";
import { cannotAct, failedAct, MAY_STILL_RUN_ACT, MAY_STILL_RUN_WHY, mayStillRun, NO_TARGET } from "./words";
import type { Verb } from "./words";

export { askPlan, asked, openAct, run } from "./acts";
export type { Verb } from "./words";

/** Checked at runtime on bb-app 0.50.1 (app.tsx says why). */
// (bb draws a name it does not know as its default mark: "FolderMinus" was read in bb-app 0.50.1's own bundle, among
// the names its icon component maps, and seen drawn in the menu at 1280 and 390. Retire is NOT a bin: bb's own Delete, two rows below it in
// the same menu, is the red bin, and a person who means Retire must not find two of them. Its mark is the folder
// with a minus: a retire deletes the agent's home. The entry keeps its destructive tone.)
const ICON = { stop: "Square", start: "Play", restart: "RotateCcw", retire: "FolderMinus", oats: "Bot" } as const;

/**
 * The kernel says that no harness is loaded for it (`running: false` beside a session that is
 * there): the row's "not loaded". It does not run. The plugin's one reading of the row (`rest`,
 * model/rest.ts), not the drawn state: an agent with no harness loaded that also carries a claim
 * is drawn "Needs you", and it does not run either.
 */
const unloaded = (agent: Agent): boolean => rest(agent) === "unloaded";
/**
 * It does not run and nobody stopped it, by the same reading: no harness is loaded, or its session
 * ended by itself ("shell", or a row that says "exited"). Such an agent can be started, and is
 * never "already running", whatever it is drawn as (with a claim, or bb's question: "Needs you").
 */
const atRest = (agent: Agent): boolean => unloaded(agent) || rest(agent) === "ended";

/**
 * The four acts, in the order every place lists them: the name on a button (the Desktop's, with
 * "…": it opens a dialog), the entry in bb's own thread menu (where bb's Stop sits beside ours,
 * hence "(OATS)"), the command's title and its default shortcut (the Desktop's letters after its
 * leader: X, R, S, D; bb's own chord in the leader's place), and the states it applies to.
 */
export const ACTS: readonly {
  verb: Verb;
  button: string;
  menu: string;
  command: string;
  key: string;
  icon: string;
  destructive: boolean;
  /** `thread`: bb's own row of the agent's thread, where the roster draws it on one (null: none). */
  when: (state: AgentState, agent: Agent, thread: BbThread | null) => boolean;
}[] = [
  { verb: "stop", button: "Stop…", menu: "Stop (OATS)", command: "OATS: Stop agent…", key: "x", icon: ICON.stop, destructive: false, 
    // An agent that runs is stopped. So is one that runs outside OATS (the state "outside": OATS
    // recorded it stopped and the kernel reports its harness running): Stop asks the provider to
    // stop it again. README, "Outside OATS".
    when: (state) => state === "working" || state === "idle" || state === "needs-you" || state === "outside",
  },
  {
    verb: "start",
    button: "Start…",
    menu: "Start (OATS)",
    command: "OATS: Start agent…",
    key: "s",
    icon: ICON.start,
    destructive: false,
    // An agent that does not run can be started: one whose session ended, one that is stopped, and
    // one the kernel calls stopped while bb holds a question on its thread (it then counts as
    // needing you, so the kernel's word is asked too). The thread's own row offers Start for the
    // same agents. And one that is IDLE WITH NO HARNESS LOADED (the kernel's own word, `running:
    // false`, beside a session that is there: "Idle · not loaded"): its row says that it does not
    // run, so Start opens, and the dialog says that it begins a new conversation.
    // (`recordedStopped`: the kernel calls it stopped beside any word where the row says how its session ended.)
    // A FAILED agent has ONE act (`failedAct`): Start where the kernel's row says it does not run.
    when: (state, agent, thread) => (state === "error" ? failedAct(agent, thread) === "start" : state === "stopped" || recordedStopped(agent) || agent.runtimeState === "stopped" || atRest(agent)),
  },
  { verb: "restart", button: "Restart…", menu: "Restart (OATS)", command: "OATS: Restart agent…", key: "r", icon: ICON.restart, destructive: false, 
    // Not for a stopped agent, nor one that runs outside OATS; nor one that NEVER RAN (bb says its
    // thread failed at its start): nothing runs, and Start offers the harness and the model.
    // And of a FAILED agent, only one whose harness still runs, or of which that is not known (`failedAct`).
    when: (state, agent, thread) => state !== "stopped" && state !== "outside" && rest(agent, thread) !== "never-started" && (state !== "error" || failedAct(agent, thread) === "restart"),
  },
  { verb: "retire", button: "Retire…", menu: "Retire (OATS)", command: "OATS: Retire agent…", key: "d", icon: ICON.retire, destructive: true, when: () => true },
];
const shortcut = (key: string): PluginCommandShortcut => ({ key, alt: true, shift: true });

/** How long bb's menu may take to leave the screen before the dialog opens all the same: a press is never lost. */
const MENU_GONE_WITHIN_MS = 1500;
const MENU_LOOK_MS = 16;
/**
 * Whether bb's own menu is still ON SCREEN: an entry of it is drawn inside the window. bb takes a
 * menu out of the page when it has faded (at a desk's width); a sheet (at a phone's width) stays in
 * the page, closed, slid out below the window: so what is asked is where its entries ARE.
 */
function menuOnScreen(): boolean {
  for (const entry of Array.from(document.querySelectorAll('[role="menuitem"]'))) {
    const box = entry.getBoundingClientRect();
    if (box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth) return true;
  }
  return false;
}
/**
 * Open a dialog that was asked for from bb's own menu AFTER that menu has left the screen. bb
 * closes its menu (a sheet, at a phone's width) with an animation, after the entry's `run`: a
 * dialog opened at once is drawn UNDER its last frames, its buttons covered. With no menu on
 * screen (a press of a page's button, a key) this opens at once.
 */
export function afterMenu(open: () => void): void {
  if (typeof document === "undefined" || !menuOnScreen()) return open();
  let done = false;
  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(limit);
    open();
  };
  // Looked at about once a frame: a sheet that slides out changes nothing in the page that could be listened for.
  const look = () => {
    if (done) return;
    if (menuOnScreen()) setTimeout(look, MENU_LOOK_MS);
    else finish();
  };
  setTimeout(look, MENU_LOOK_MS);
  const limit = setTimeout(finish, MENU_GONE_WITHIN_MS);
}

/**
 * The acts that apply to an agent now, and why they are held when they are (the roster is the last
 * one read). For any agent the roster names, with a bb thread or without one (its thread gone, or
 * an agent on tmux): its state is the model's one rule (`state`). Start and Restart are offered
 * for an agent on tmux as for one on bb (and for no other session provider's): its dialog starts it (bringing back a session that was
 * lost: `oats session start --resume`) or restarts it, opens no thread, and says where it runs.
 */
export function actsFor(oats: Oats, instance: string): { verb: Verb; label: string; destructive: boolean; held: boolean }[] {
  if (oats.phase !== "ready") return [];
  const agent = oats.nodeByInstance.get(instance)?.agent ?? oats.agents.find((each) => each.instance === instance);
  if (agent === undefined) return [];
  const node = oats.nodeByInstance.get(instance);
  const now = node?.state ?? state(agent, null);
  const held = oats.stale !== null;
  // Start and Restart are this plugin's for an agent on bb and for one on tmux; an agent of another session provider has neither.
  const starts = agent.backend === "bb" || agent.backend === "tmux";
  return ACTS.filter((act) => act.when(now, agent, node?.thread ?? null) && (starts || (act.verb !== "start" && act.verb !== "restart"))).map((act) => ({ verb: act.verb, label: act.button, destructive: act.destructive, held }));
}

/**
 * The acts of one agent as buttons, for a place that shows that agent (the instance panel, the
 * agent's own page): the ones that apply to its state, each opening its dialog; off while the
 * roster is the last one read, with no reason of their own: every place that draws them draws
 * the notice that says "Acts are off.", with Retry (the thread's line, the outside line, the
 * panel's notice): an act that is off is never alone on a screen. It reads the roster itself and needs
 * nothing mounted above it (the dialogs are the app overlay's). Nothing where no act applies, and
 * for an agent the roster does not name.
 */
export function AgentActs({ instance, except }: { instance: string; /** verbs another part of the same place draws for this agent (the page's line of an agent that runs outside OATS has Stop…, Start… and Retire…, so this draws nothing there): left out here, so that no act is on a page twice */ except?: readonly Verb[] }) {
  const oats = useOats();
  // Behind a result that says the agent changed, until the roster is read again: the acts are off (app/roster/reading.tsx).
  const reading = useReading(instance);
  const acts = actsFor(oats, instance).filter((act) => except === undefined || !except.includes(act.verb));
  if (acts.length === 0) return null;
  return (
    <div data-testid="oats-agent-acts" className="flex min-w-0 flex-wrap items-center gap-2">
      {acts.map((act) => (
        <Button key={act.verb} data-testid={`oats-agent-act-${act.verb}`} disabled={act.held || reading} onClick={() => openAct(act.verb, instance)}>
          {act.label}
        </Button>
      ))}
    </div>
  );
}

/** How long the first read may take before the menus say that OATS is being read: a normal start flashes no entry onto every menu. */
const READING_AFTER_MS = 1_000;

type ActionData = { oats: Oats; /** the first read has been in flight for more than READING_AFTER_MS */ slow: boolean };
function useActionData(): ActionData {
  const oats = useOats();
  // (The menu's entries ask whether an agent is behind a result, `readingNow`: drawn again when such a mark comes or goes.)
  useActed();
  const reading = oats.phase === "loading";
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!reading) {
      setSlow(false);
      return;
    }
    const timer = setTimeout(() => setSlow(true), READING_AFTER_MS);
    return () => clearTimeout(timer);
  }, [reading]);
  return { oats, slow };
}

/**
 * The roster as the overlay last drew it, for a command: bb asks a command whether it applies, and
 * runs it, outside React, with the thread in view alone.
 */
let roster: Oats | null = null;
onWindowReset(() => {
  roster = null;
});
function Overlay() {
  // The one slot that is drawn on every screen: it keeps what the settings say for the window's next load (app/mode.ts).
  useRememberSettings();
  const oats = useOats();
  roster = oats;
  // A thread that bb archived or deleted under an agent that ran: told at once, and it stays (a warning,
  // not a failure), with the way to stop the agent through OATS. Looked for at each draw: the rule is left.ts's.
  const busy = useActsBusy();
  const rpc = useRpc<Contract>();
  useEffect(() => {
    lookForLeft(oats, {
      busy,
      // The server reads OATS again and answers with that read's stamp; then the window reads what the server holds.
      ask: () =>
        rpc.call("refresh", null).then(
          ({ at }) => {
            // (Not `retry`: that is a PERSON's press of the roster's Retry, on which the places that failed for the same cause read again.)
            oats.reread();
            return at;
          },
          () => null,
        ),
      tell: (instance) => notify({ tone: "unknown", title: mayStillRun(instance), lines: [MAY_STILL_RUN_WHY], open: { label: MAY_STILL_RUN_ACT, run: () => openAct("stop", instance) } }),
    });
  });
  return <ActsOverlay />;
}
/**
 * The agent of the thread in view, for a command (this feature's, and the board's): from the roster the overlay last
 * drew, so `undefined` until the overlay has drawn once, while OATS is not ready, and for a thread that is no agent's:
 * a command reads that as "not available", never as an error. It says nothing of an agent behind a result ("Reading…").
 */
export const nodeIn = (threadId: string | null): Node | undefined => (roster?.phase === "ready" && threadId !== null ? roster.nodeByThread.get(threadId) : undefined);

/** A command's key was pressed for the agent of the thread in view: open the act's dialog, or say in one line why it cannot act. */
function runCommand(verb: Verb, threadId: string | null): void {
  const node = nodeIn(threadId);
  // One line about the key that was pressed, not the failure of an act: it leaves by itself.
  const say = (title: string) => notify({ tone: "hint", title });
  // Whose thread it is is known only from a roster that was read: until then the line says what the thread's menu says.
  if (roster === null || roster.phase === "loading") return say("OATS agents: reading…");
  if (roster.phase === "failed") return say(`OATS agents: can't be read. ${failureWords(roster, roster.machine).title}.`);
  if (node === undefined) return say(NO_TARGET);
  if (roster.stale !== null) return say(`Stop, Start, Restart and Retire come back when OATS is read again.`);
  const { state, agent } = node;
  // Behind a result that says this agent changed: its acts are off until the roster is read again, and a key does
  // nothing meanwhile (and says nothing: the thread's line says "Reading…").
  if (readingNow(roster, agent.instance)) return;
  // (An agent that runs outside OATS runs: its harness does, whatever OATS recorded. Never "is stopped" of it.)
  // And never "is already running" of a row that says no harness is loaded.
  const why = cannotAct(verb, agent.instance, { running: state === "outside" || ((state === "working" || state === "idle" || state === "needs-you") && !atRest(agent)), known: state !== "unreachable" });
  // The menu's own rule decides; the sentence says why in the Desktop's words where it has one.
  if (!ACTS.find((act) => act.verb === verb)!.when(state, agent, node.thread)) return say(why ?? `${agentName(agent.instance)} can't be ${verb === "stop" ? "stopped" : verb === "start" ? "started" : "restarted"} now.`);
  openAct(verb, agent.instance);
}

/**
 * Each act as a command of bb's palette, with a default shortcut a person rebinds in bb's Keyboard
 * settings (the Desktop's D-174, with bb's own keys: no leader). It acts on the agent whose thread
 * is in view. It is listed everywhere, as on the Desktop: where it cannot act (no thread in view, a
 * thread that is no agent's, a state the act does not apply to) its key says why in one line, and
 * never does nothing. ONE exception, ruled with L13's form (24 Nov 2026): behind a result that says
 * the agent changed, until the roster is read again, the key does nothing AND says nothing: every
 * act of that agent is off for those seconds, and no sentence was to be added for it (its thread's
 * line says "Reading…").
 */
export const commands: readonly PluginCommandRegistration[] = ACTS.map((act) => ({
  id: `agent-${act.verb}`,
  title: act.command,
  defaultShortcut: shortcut(act.key),
  run: (context) => runCommand(act.verb, context.threadId),
}));

/**
 * The OATS entries are a group of their own in bb's thread menus, which bb sets apart with a
 * separator: by the SDK's string order of groups it stands after bb's organize group and before
 * bb's settings and lifecycle groups (Stop, Archive, Delete), so that "Retire (OATS)" never
 * stands directly over bb's Delete. The SDK allows no more: bb's own entries cannot be taken out
 * of an agent's menu, nor asked to confirm.
 */
export const OATS_GROUP = "3_oats";

export function register(app: PluginAppBuilder): void {
  // The group's first row names the agent the entries act on, and its state: a menu covers the row
  // it was opened from (at a phone's width, most of the list), and a person checks the target here.
  // bb's menus have no heading: it is a row that is off.
  app.slots.experimental_threadAction({
    id: "agent",
    // (bb also lists a thread action where a person picks a row's quick actions, by this title: it says what the row is.)
    title: "OATS agent's name and state",
    icon: ICON.oats,
    group: OATS_GROUP,
    order: -1,
    useData: useActionData,
    item: ({ thread, data }: PluginThreadActionItemInput<ActionData>): PluginThreadAction | null => {
      const node = data.oats.phase === "ready" ? data.oats.nodeByThread.get(thread.id) : undefined;
      if (node === undefined) return null;
      // Behind a result that says the agent changed, until the roster is read again: never the state of before, stated plainly (app/roster/reading.tsx).
      return { label: `${agentName(node.agent.instance)} · ${readingNow(data.oats, node.agent.instance) ? READING : STATE[node.state].word}`, icon: ICON.oats, disabled: true, run: () => undefined };
    },
  });

  // One lifecycle action each in every thread menu, shown only on a thread that is an OATS agent
  // and only in the states it applies to. Each goes through OATS, so a stopped agent stays stopped.
  ACTS.forEach((act, order) => {
    app.slots.experimental_threadAction({
      id: act.verb,
      title: act.menu,
      icon: act.icon,
      group: OATS_GROUP,
      order,
      useData: useActionData,
      item: (input: PluginThreadActionItemInput<ActionData>): PluginThreadAction | null => {
        const { oats } = input.data;
        if (oats.phase !== "ready") return null;
        const node = oats.nodeByThread.get(input.thread.id);
        if (node === undefined || !act.when(node.state, node.agent, node.thread)) return null;
        const variant = act.destructive ? "destructive" : "default";
        // On the last roster read, while OATS cannot be read, the acts are HELD (the Desktop's rule):
        // the entry stays where it was, off, so that a person sees that the act exists and does not
        // reach for bb's own Stop. A menu has no place for a reason: the roster's notice says "Acts are off.", with Retry.
        if (oats.stale !== null) return { label: act.menu, icon: act.icon, variant, disabled: true, run: () => undefined };
        // And behind a result that says this agent changed: every act of it is off until the roster is read again (the row over them says "Reading…").
        if (readingNow(oats, node.agent.instance)) return { label: act.menu, icon: act.icon, variant, disabled: true, run: () => undefined };
        // From bb's own menu: the dialog opens once that menu is gone (it closes with an animation, over the dialog).
        return { label: act.menu, icon: act.icon, variant, run: () => afterMenu(() => openAct(act.verb, node.agent.instance)) };
      },
    });
  });
  for (const command of commands) app.commands.register(command);

  // With no roster at all (never read, or being read for the first time) which thread is an agent is
  // not known: every thread's menu then has ONE entry, off, that says so and why. Never silence:
  // without it only bb's own Stop, Archive and Delete would be there.
  app.slots.experimental_threadAction({
    id: "unreadable",
    title: "OATS agents",
    icon: ICON.oats,
    group: OATS_GROUP,
    order: 4,
    useData: useActionData,
    item: ({ data }: PluginThreadActionItemInput<ActionData>): PluginThreadAction | null => {
      const { oats, slow } = data;
      // With bb's own thread list (the default) the plugin adds nothing to the menu of a thread it does not know to be an agent's.
      if (!ownThreadList()) return null;
      if (oats.phase === "failed") {
        return { label: "OATS agents: can't be read", detail: failureWords(oats, oats.machine).title, icon: ICON.oats, disabled: true, run: () => undefined };
      }
      if (oats.phase === "loading" && slow) return { label: "OATS agents: reading…", icon: ICON.oats, disabled: true, run: () => undefined };
      return null;
    },
  });

  // Draws the dialog of each act, wherever it was asked from.
  app.slots.experimental_appOverlay({ id: "acts", component: Overlay });
}
