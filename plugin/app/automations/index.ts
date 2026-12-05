// Automations' slots: the page, and its row in the "oats" block at the top of the plugin's thread
// list, which carries a mark while a schedule's last run failed. Like the workspace's pages it
// stays out of bb's own navigation. The components are in this directory.
// Where bb's own thread list stays (the default) the list is the Agents page's view Automations
// (app/agents/): this route then draws one automation's page, and that view where it names none.
import type { PluginAppBuilder } from "@get-bb/plugin-sdk/app";
import { AutomationRoute } from "../agents";
import { ownThreadList } from "../mode";
import { addPageLink, shownPage } from "../workspace/pages";
import { AutomationsPage, PATH } from "./Page";
import { useFailedRunMark } from "./read";

/** Checked at runtime on bb-app 0.50.1 (app.tsx says why). */
const ICON = "Clock";

export function register(app: PluginAppBuilder): void {
  // Where bb's own thread list stays (the default) the lists are the Agents page's view Automations (app/agents): this
  // route is one automation's own page, and with no row named it is that view. No mark on its sub-tab: what failed is said on its own row there.
  if (!ownThreadList()) {
    app.slots.navPanel({ id: "automations", title: "Automations", icon: ICON, path: PATH, experimental_hideFromNavigation: true, component: AutomationRoute });
    return;
  }
  app.slots.navPanel({ id: "automations", title: "Automations", icon: ICON, path: PATH, experimental_hideFromNavigation: true, component: shownPage(PATH, AutomationsPage) });
  addPageLink({ path: PATH, title: "Automations", useMark: useFailedRunMark });
}
