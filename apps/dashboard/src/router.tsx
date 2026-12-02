import { createBrowserRouter, Navigate } from "react-router";
import { LoginPage, SignupPage } from "./features/account/AuthPages";
import { HomePage, NotFoundPage } from "./features/account/HomePage";
import { CollectPage } from "./features/collect/CollectPage";
import { InboxPage } from "./features/inbox/InboxPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { AppFrame } from "./features/shell/AppFrame";
import { RequireAccount } from "./features/shell/RequireAccount";
import { SpaceEditorPage } from "./features/spaces/SpaceEditor";
import { SpacesPage } from "./features/spaces/SpacesPage";
import { HostedWallPage } from "./features/wall/HostedWallPage";
import { WallEditorPage } from "./features/walls/WallEditor";
import { WallsPage } from "./features/walls/WallsPage";

export const router = createBrowserRouter([
  { path: "/", element: <HomePage /> },
  { path: "/login", element: <LoginPage /> },
  { path: "/signup", element: <SignupPage /> },
  // Public: what customers and visitors open.
  { path: "/c/:slug", element: <CollectPage /> },
  { path: "/w/:slug", element: <HostedWallPage /> },
  // Signed in.
  {
    element: (
      <RequireAccount>
        <AppFrame />
      </RequireAccount>
    ),
    children: [
      { path: "/inbox", element: <InboxPage /> },
      { path: "/spaces", element: <SpacesPage /> },
      { path: "/spaces/:id", element: <SpaceEditorPage /> },
      { path: "/walls", element: <WallsPage /> },
      { path: "/walls/:id", element: <WallEditorPage /> },
      { path: "/settings", element: <SettingsPage /> },
      { path: "/app", element: <Navigate to="/inbox" replace /> },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);
