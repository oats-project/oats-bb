// The roster's slots: the line of chips under an agent's thread header, and, only where the
// setting `threadList` is on (app/mode.ts), the sidebar's thread list (the agents as a tree).
// With it off, the default, bb's own thread list stays: the agents are bb threads in it.
import type { PluginAppBuilder } from "@get-bb/plugin-sdk/app";
import { ownThreadList } from "../mode";
import { IdentityRow } from "./IdentityRow";
import { Sidebar } from "./Sidebar";

export function register(app: PluginAppBuilder): void {
  // bb takes the first installed thread list plugin for its sidebar: registering one IS taking the sidebar.
  if (ownThreadList()) {
    app.slots.experimental_threadList({
      id: "agents",
      title: "OATS agents",
      description: "Your OATS agents as a tree, children under parents, then every other thread.",
      component: Sidebar,
    });
  }
  app.slots.experimental_threadHeaderRow({ id: "identity", order: 0, component: IdentityRow });
}
