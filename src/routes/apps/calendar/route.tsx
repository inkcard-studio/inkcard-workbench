import { InkAppVersionShell } from "~/features/inkapps/inkapp-version-shell";
import { INKAPP_REGISTRY } from "~/features/inkapps/registry";
import { CalendarV1Workspace } from "./v1";
import { CalendarV2Workspace } from "./v2";

const CALENDAR_APP_META = INKAPP_REGISTRY.find((app) => app.id === "calendar") ?? INKAPP_REGISTRY[0];

export function CalendarAppPage() {
  return (
    <InkAppVersionShell
      app={CALENDAR_APP_META}
      renderVersion={(version) => (version.appVer === 2 ? <CalendarV2Workspace /> : <CalendarV1Workspace />)}
    />
  );
}
