import { useMutation } from "@tanstack/react-query";
import {
  Inbox,
  LayoutGrid,
  LogOut,
  Menu,
  Monitor,
  Moon,
  NotebookPen,
  Plus,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";
import type { Account } from "@kindwall/shared";
import {
  Avatar,
  Button,
  Choice,
  Dialog,
  Field,
  Select,
  setTheme,
  TextInput,
  useThemeChoice,
  useToast,
  type ThemeChoice,
} from "../../design";
import { errorMessage, fieldErrors, request } from "../../lib/api";
import { useOverview, useReplaceAccount, useSignedIn } from "../../lib/queries";
import { Wordmark } from "./Brand";

function NavItem({
  to,
  icon,
  label,
  count,
}: {
  to: string;
  icon: ReactNode;
  label: string;
  count?: number | undefined;
}) {
  const countId = useId();
  return (
    <NavLink to={to} className="rail__link" aria-describedby={count ? countId : undefined}>
      {icon}
      <span>{label}</span>
      {count ? (
        <>
          <span className="k-count k-count--mark rail__count" aria-hidden="true">
            {count > 99 ? "99+" : count}
          </span>
          <span className="k-sr" id={countId}>
            {count} waiting for review
          </span>
        </>
      ) : null}
    </NavLink>
  );
}

function WorkspacePicker({ account }: { account: Account }) {
  const replaceAccount = useReplaceAccount();
  const navigate = useNavigate();
  const toast = useToast();
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");

  const switchTo = useMutation({
    mutationFn: (id: string) =>
      request<Account>(`/api/workspaces/${id}/switch`, { method: "POST" }),
    onSuccess: (next) => {
      replaceAccount(next);
      navigate("/inbox");
      toast.ok(`Switched to ${next.workspace.name}.`);
    },
    onError: (error) => toast.error(errorMessage(error)),
  });

  const create = useMutation({
    mutationFn: () => request<Account>("/api/workspaces", { json: { name } }),
    onSuccess: (next) => {
      setCreating(false);
      setName("");
      replaceAccount(next);
      navigate("/spaces");
      toast.ok(`Created ${next.workspace.name}.`);
    },
  });

  return (
    <div className="picker">
      <label className="picker__label" htmlFor="workspace-picker">
        Workspace
      </label>
      <div className="picker__row">
        {account.workspaces.length > 1 ? (
          <Select
            id="workspace-picker"
            value={account.workspace.id}
            disabled={switchTo.isPending}
            onChange={(e) => switchTo.mutate(e.target.value)}
          >
            {account.workspaces.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        ) : (
          <output id="workspace-picker" className="picker__name">
            {account.workspace.name}
          </output>
        )}
        <Button
          tone="quiet"
          icon
          size="sm"
          aria-label="New workspace"
          title="New workspace"
          onClick={() => setCreating(true)}
        >
          <Plus aria-hidden="true" />
        </Button>
      </div>
      {creating ? (
        <Dialog
          title="New workspace"
          description="A separate set of spaces, walls and members, e.g. for a client or another business."
          onClose={() => setCreating(false)}
          onSubmit={() => create.mutate()}
          footer={
            <>
              <Button onClick={() => setCreating(false)}>Cancel</Button>
              <Button type="submit" tone="primary" busy={create.isPending} disabled={!name.trim()}>
                Create workspace
              </Button>
            </>
          }
        >
          <Field label="Name" error={fieldErrors(create.error).name}>
            {(wiring) => (
              <TextInput
                {...wiring}
                value={name}
                maxLength={80}
                autoFocus
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          {create.error && !fieldErrors(create.error).name ? (
            <p className="k-field__error">{errorMessage(create.error)}</p>
          ) : null}
        </Dialog>
      ) : null}
    </div>
  );
}

function ThemeSwitch() {
  const choice = useThemeChoice();
  return (
    <Choice<ThemeChoice>
      label="Colour theme"
      value={choice}
      onChange={setTheme}
      options={[
        {
          value: "system",
          label: (
            <>
              <Monitor aria-hidden="true" />
              <span className="k-sr">Match system</span>
            </>
          ),
        },
        {
          value: "light",
          label: (
            <>
              <Sun aria-hidden="true" />
              <span className="k-sr">Light</span>
            </>
          ),
        },
        {
          value: "dark",
          label: (
            <>
              <Moon aria-hidden="true" />
              <span className="k-sr">Dark</span>
            </>
          ),
        },
      ]}
    />
  );
}

/** The signed-in layout: navigation rail, workspace picker, and the page. */
export function AppFrame() {
  const account = useSignedIn();
  const overview = useOverview();
  const replaceAccount = useReplaceAccount();
  const navigate = useNavigate();
  const location = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => setMenuOpen(false), [location.pathname]);

  const signOut = useMutation({
    mutationFn: () => request<void>("/api/account/logout", { method: "POST" }),
    onSettled: () => {
      replaceAccount(null);
      navigate("/login");
    },
  });

  return (
    <div className="frame" data-menu={menuOpen ? "open" : undefined}>
      <a className="k-skip" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <Wordmark />
        <Button
          tone="quiet"
          icon
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          aria-controls="rail"
          onClick={() => setMenuOpen((open) => !open)}
        >
          {menuOpen ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
        </Button>
      </header>

      <aside className="rail" id="rail">
        <div className="rail__brand">
          <Wordmark />
        </div>
        <WorkspacePicker account={account} />
        <nav className="rail__nav" aria-label="Main">
          <NavItem
            to="/inbox"
            icon={<Inbox aria-hidden="true" />}
            label="Inbox"
            count={overview.data?.pending}
          />
          <NavItem to="/spaces" icon={<NotebookPen aria-hidden="true" />} label="Spaces" />
          <NavItem to="/walls" icon={<LayoutGrid aria-hidden="true" />} label="Walls" />
          <NavItem to="/settings" icon={<Settings aria-hidden="true" />} label="Settings" />
        </nav>
        <div className="rail__foot">
          <ThemeSwitch />
          <div className="rail__me">
            <Avatar name={account.user.name} size={32} />
            <div className="rail__who">
              <span className="rail__name">{account.user.name}</span>
              <span className="rail__email">{account.user.email}</span>
            </div>
            <Button
              tone="quiet"
              icon
              size="sm"
              aria-label="Sign out"
              title="Sign out"
              busy={signOut.isPending}
              onClick={() => signOut.mutate()}
            >
              <LogOut aria-hidden="true" />
            </Button>
          </div>
        </div>
      </aside>
      <button
        type="button"
        className="scrim"
        aria-hidden="true"
        tabIndex={-1}
        onClick={() => setMenuOpen(false)}
      />

      <main className="frame__main" id="main" tabIndex={-1}>
        <Outlet />
      </main>
    </div>
  );
}
