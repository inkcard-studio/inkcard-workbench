import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { RouterProvider } from "react-router";
import { confirmOverlay } from "~/components/ui/confirm-dialog";
import { Provider } from "~/components/ui/provider";
import { Toaster } from "~/components/ui/toaster";
import { AppProvider } from "~/features/app-state/app-provider";
import { router } from "~/router";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Provider>
      <AppProvider>
        <RouterProvider router={router} />
      </AppProvider>
      <Toaster />
      <confirmOverlay.Viewport />
    </Provider>
  </StrictMode>,
);
