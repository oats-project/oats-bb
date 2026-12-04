// The home's slots: the agents' page (a tab of the plugin's one entry: app/entry) and the same
// view as the fixed side-panel tab of an OATS agent's thread.
import type { ExperimentalThreadTabProps, PluginAppBuilder } from "@get-bb/plugin-sdk/app";
import { AgentsRoute } from "../agents";
import { ownThreadList, registeredTitle } from "../mode";
import { useOats } from "../oats";
import { shownPage } from "../workspace/pages";
import { rememberedAgent } from "./agent-tab";
import { HomePage, HomeTab, useHomeBadge } from "./Home";

/** Checked at runtime on bb-app 0.50.1 (app.tsx says why). */
const ICON = "Bot";

/**
 * Whether a thread has the plugin's tab. With bb's own thread list (the default) only an OATS
 * agent's thread has it: one the roster names, or, while the roster cannot be read, one the tab
 * showed an agent on. Where the plugin draws the thread list itself, every thread has it (the home).
 */
export function useTabOnThread({ threadId }: ExperimentalThreadTabProps): boolean {
  const oats = useOats();
  if (ownThreadList()) return true;
  return oats.phase === "ready" ? oats.nodeByThread.has(threadId) : rememberedAgent(threadId) !== undefined;
}

export function register(app: PluginAppBuilder): void {
  app.slots.navPanel({
    id: "home",
    title: registeredTitle(),
    icon: ICON,
    path: "home",
    experimental_hideFromNavigation: true,
    // Where bb's own thread list stays (the default), the agents and the automations are ONE page (app/agents).
    component: ownThreadList() ? shownPage("home", HomePage) : AgentsRoute,
    experimental_useBadge: useHomeBadge,
  });
  app.slots.experimental_tab({
    id: "home",
    context: { kind: "thread" },
    availability: "fixed",
    title: registeredTitle(),
    icon: ICON,
    layout: "flush",
    useVisible: useTabOnThread,
    component: HomeTab,
  });
}
