// The plugin's ONE entry in bb's navigation. Its name is the setting `title` (app/mode.ts). It
// opens the first page the setting `pages` shows: Agents › Running (app/agents/; Agents ›
// Automations where the agents are not shown), then Souls, Capabilities, Teams, Machines. With the
// plugin's own thread list: Automations, then the home, then those four. The navigation at the top
// of each page (app/workspace/Workspace.tsx) leads to the others, each at its own route.
import type { ComponentType } from "react";
import type { PluginAppBuilder, PluginNavPanelProps } from "@get-bb/plugin-sdk/app";
import { AutomationsPage } from "../automations/Page";
import { HomePage, useHomeBadge } from "../home/Home";
import { registeredTitle } from "../mode";
import { CapabilitiesPage, MachinesPage, TeamsPage } from "../workspace/Lists";
import { AgentsRoute } from "../agents";
import { ownThreadList } from "../mode";
import { shownPage, stripNow, tabShown, usePagesShown, WORKSPACE } from "../workspace/pages";
import type { StripTab } from "../workspace/pages";
import { SoulsPage } from "../workspace/Souls";

/** Checked at runtime on bb-app 0.50.1 (app.tsx says why). */
const ICON = "Bot";
export const ENTRY = "oats";

const PAGE: Record<StripTab, ComponentType<PluginNavPanelProps>> = {
  automations: shownPage("automations", AutomationsPage),
  home: shownPage("home", HomePage),
  souls: shownPage("souls", SoulsPage, WORKSPACE.path),
  capabilities: shownPage("capabilities", CapabilitiesPage, WORKSPACE.path),
  teams: shownPage("teams", TeamsPage, WORKSPACE.path),
  machines: shownPage("machines", MachinesPage, WORKSPACE.path),
};

/** The first page that is shown, at its start. */
function Entry(props: PluginNavPanelProps) {
  const pages = usePagesShown();
  // Not known until bb has read the settings: nothing is drawn till then, never one page and then another.
  if (!pages.known) return null;
  const first = stripNow().find((page) => tabShown(pages, page.path));
  if (first === undefined) {
    return (
      <p data-testid="oats-no-pages" className="p-4 text-sm text-foreground">
        No page is shown: the plugin's setting "Pages shown" names none.
      </p>
    );
  }
  const First = first.path === "home" && !ownThreadList() ? AgentsRoute : PAGE[first.path];
  return <First {...props} subPath="" />;
}

export function register(app: PluginAppBuilder): void {
  app.slots.navPanel({ id: ENTRY, title: registeredTitle(), icon: ICON, path: ENTRY, component: Entry, experimental_useBadge: useHomeBadge });
}
