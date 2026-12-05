// The Agents page's routes, where bb's own thread list stays (the default: app/mode.ts). The page
// has no slot of its own. Its view Running is drawn at the plugin's entry (app/entry) and at the
// agents' route (`home`, app/home); its view Automations at the automations' route with no row
// named (app/automations). So every address that led to the old home or to the old Automations
// list leads to one of its two views.
import type { PluginNavPanelProps } from "@get-bb/plugin-sdk/app";
import { AutomationsPage, PATH, routeOf } from "../automations/Page";
import { NotShown, shownPage, usePagesShown } from "../workspace/pages";
import { AgentsPage } from "./Page";
import type { AgentsView } from "./Page";

export { AgentsPage } from "./Page";

/** The page, while the setting `pages` shows its agents (`home`) or its automations (`automations`). */
export function AgentsRoute(props: PluginNavPanelProps & { view?: AgentsView }) {
  const pages = usePagesShown();
  // Not known until bb has read the settings: nothing is drawn till then.
  if (!pages.known) return null;
  return pages.has("home") || pages.has("automations") ? <AgentsPage {...props} /> : <NotShown path="home" />;
}

const RowPage = shownPage(PATH, AutomationsPage, "home");
/** The automations' route: one automation's own page where the address names one; else the Agents page's Automations view, which lists them. */
export function AutomationRoute(props: PluginNavPanelProps) {
  return routeOf(props.subPath).openId === null ? <AgentsRoute {...props} view="automations" /> : <RowPage {...props} />;
}
