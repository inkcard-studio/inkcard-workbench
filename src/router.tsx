import { Navigate, createHashRouter } from "react-router";
import { RouteErrorBoundary } from "~/components/layout/error-boundary";
import { RootLayout } from "~/components/layout/root-layout";
import { CalendarAppPage } from "~/routes/apps/calendar/route";
import { CountdownAppPage } from "~/routes/apps/countdown";
import { PlateLimitAppPage } from "~/routes/apps/plate-limit";
import { AppsPage } from "~/routes/apps/route";
import { TimetableAppPage } from "~/routes/apps/timetable";
import { DevicePage } from "~/routes/device/route";
import { EditorPage } from "~/routes/editor/route";
import { HomePage } from "~/routes/home/route";
import { BleOtaPage } from "~/routes/tools/ble-ota";
import { BleUartPage } from "~/routes/tools/ble-uart";
import { ToolsPage } from "~/routes/tools/route";
import { SwsFlasherPage } from "~/routes/tools/sws-flasher";

export const router = createHashRouter([
  {
    path: "/",
    Component: RootLayout,
    ErrorBoundary: RouteErrorBoundary,
    children: [
      { index: true, Component: HomePage },
      { path: "cards/:templateId", Component: EditorPage },
      { path: "editor/:templateId", Component: EditorPage },
      { path: "apps", Component: AppsPage },
      { path: "apps/calendar", Component: CalendarAppPage },
      { path: "apps/timetable", Component: TimetableAppPage },
      { path: "apps/countdown", Component: CountdownAppPage },
      { path: "apps/plate-limit", Component: PlateLimitAppPage },
      { path: "device", Component: DevicePage },
      { path: "tools", Component: ToolsPage },
      { path: "tools/ota", Component: BleOtaPage },
      { path: "tools/sws", Component: SwsFlasherPage },
      { path: "tools/uart", Component: BleUartPage },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
