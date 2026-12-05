// The dock: one row at the bottom of the plugin's pages where a person writes to ONE agent, the
// expert (the settings `expert`, a soul, and `expertName`). What is written goes to the newest
// agent of that soul that may be written to, through the home's one guarded send; with none, a
// new one is started with the text as its task. The dock says the expert's state as a dot, what
// it waits for where it waits for the person, and opens its thread. Drawn where bb's own thread
// list stays (app/mode.ts `useExpert`): no expert set, no dock.
import { useEffect, useMemo, useRef, useState } from "react";
import { useBbNavigate, useRpc, useSdk } from "@get-bb/plugin-sdk/app";
import type { rpcContract } from "../../contract";
import { labelOf } from "../agents/model";
import { board } from "../home/board";
import type { Entry } from "../home/board";
import { guarded, mayWrite, sendText } from "../home/send";
import { newKey } from "../keys";
import { useOats } from "../oats";
import { useNow } from "../roster/now";
import { Button, Dot } from "../ui";
import { shown } from "../ui/text";
import { agentName } from "../ui/words";

export const SENT = "Sent";
export const started = (name: string): string => `Started ${name}`;
export const NOT_SENT = "Not sent";
/** The chord that puts the cursor in the dock from any page of the plugin; again, on an empty dock, it lets go. */
export const SHORTCUT = "Alt+J";
export const isShortcut = (event: { altKey: boolean; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; code?: string; key: string }): boolean =>
  event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey && (event.code === "KeyJ" || event.key.toLowerCase() === "j");
export const placeholder = (name: string): string => `Ask ${name}`;

/** Whether an agent's soul is the expert's: the soul's key as the setting gives it, or its last part (a package soul's own name). */
export const isExpert = (soul: string, key: string, rosterName: string): boolean => soul === key || rosterName === key || soul.split("/").pop() === key.split("/").pop();

/** The expert's agents, the newest first (by the last time OATS started each; one with no time last). */
export function expertsOf(entries: readonly Entry[], soulOf: (entry: Entry) => string, key: string): Entry[] {
  return entries
    .filter((entry) => isExpert(soulOf(entry), key, entry.agent.soul))
    .sort((a, b) => String(b.agent.startedAt ?? "").localeCompare(String(a.agent.startedAt ?? "")));
}

export function Dock({ expert }: { expert: { soul: string; name: string } }) {
  const oats = useOats();
  const now = useNow();
  const rpc = useRpc<typeof rpcContract>();
  const sdk = useSdk();
  const navigate = useBbNavigate();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [focused, setFocused] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    // `code` first: on a Mac, Alt+J types a character of its own, so `key` is not "j" there.
    const onKey = (event: KeyboardEvent) => {
      if (!isShortcut(event)) return;
      const field = input.current;
      if (field === null) return;
      event.preventDefault();
      if (document.activeElement === field && field.value === "") field.blur();
      else field.focus();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
  const [said, setSaid] = useState<{ words: string; failed: boolean; why?: string } | null>(null);
  const name = expert.name !== "" ? expert.name : labelOf(expert.soul.split("/").pop());
  const ready = oats.phase === "ready" ? oats : null;
  const entries = useMemo(() => (ready === null ? [] : expertsOf(board(ready.view, now).all, (entry) => ready.soulOf(entry.agent), expert.soul)), [ready, now, expert.soul]);
  const held = ready === null || ready.stale !== null;
  // The one written to: the newest that may be written to. The one shown: that one, else the newest there is.
  const target = entries.find((entry) => mayWrite({ agent: entry.agent, thread: entry.thread, held })) ?? null;
  const face = target ?? entries[0] ?? null;
  const waits = face !== null && face.status.state === "needs-you" ? (face.agent.waiting?.message ?? null) : null;
  const threadId = face?.agent.threadId ?? null;

  const send = () => {
    const words = text.trim();
    if (words === "" || busy || ready === null) return;
    setBusy(true);
    setSaid(null);
    const done =
      target !== null
        ? guarded(rpc, { agent: target.agent, thread: target.thread, held }, (agent) => sendText(sdk, agent.threadId!, words)).then(() => SENT)
        : rpc.call("spawn", { soul: expert.soul, task: words, key: newKey() }).then((answer) => started(agentName(answer.instance)));
    done.then(
      (feedback) => {
        setText("");
        setSaid({ words: feedback, failed: false });
        setBusy(false);
        ready.reread();
      },
      (error: unknown) => {
        setSaid({ words: NOT_SENT, failed: true, why: error instanceof Error ? error.message : String(error) });
        setBusy(false);
      },
    );
  };

  return (
    <form
      data-testid="oats-dock"
      data-target={target?.agent.instance ?? ""}
      className="shrink-0 border-t border-border bg-background"
      onSubmit={(event) => {
        event.preventDefault();
        send();
      }}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-1 px-4 py-2 text-sm text-foreground">
        {waits === null || waits === "" ? null : (
          <p data-testid="oats-dock-waits" dir="auto" title={shown(waits)} className="m-0 truncate text-xs text-muted-foreground">
            {shown(waits)}
          </p>
        )}
        <div className="flex min-w-0 items-center gap-2">
          {face === null ? null : (
            <span className="flex shrink-0 items-center" data-testid="oats-dock-state" data-state={face.status.state}>
              <Dot state={face.status.state} />
            </span>
          )}
          <input
            ref={input}
            aria-keyshortcuts={SHORTCUT}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            data-testid="oats-dock-text"
            type="text"
            value={text}
            disabled={busy || ready === null}
            aria-label={placeholder(name)}
            placeholder={placeholder(name)}
            className="min-h-11 min-w-0 flex-1 rounded-md border border-border bg-background px-3 py-1 text-sm text-foreground placeholder:text-muted-foreground md:min-h-8"
            onChange={(event) => setText(event.target.value)}
          />
          {focused || text !== "" ? null : (
            <kbd data-testid="oats-dock-keys" aria-hidden="true" className="hidden shrink-0 font-sans text-xs text-muted-foreground md:inline">
              Alt J
            </kbd>
          )}
          {said === null ? null : (
            <span data-testid="oats-dock-said" role="status" title={said.why === undefined ? undefined : shown(said.why)} className={`shrink-0 text-xs ${said.failed ? "text-destructive" : "text-muted-foreground"}`}>
              {said.words}
            </span>
          )}
          <Button type="submit" data-testid="oats-dock-send" disabled={busy || ready === null || text.trim() === ""}>
            Send
          </Button>
          {threadId === null ? null : (
            <Button variant="ghost" data-testid="oats-dock-open" aria-label={`Open ${name}`} onClick={() => navigate.toThread(threadId)}>
              Open
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
