import { Walkthrough, type TourControl } from "../components/Walkthrough";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, NavLink, useLocation } from "react-router-dom";
import { useMutation } from "@tanstack/react-query";
import {
  BookOpen,
  Compass,
  Braces,
  ChevronDown,
  ChevronRight,
  CircleUserRound,
  ChartNoAxesCombined,
  CreditCard,
  FlaskConical,
  Gauge,
  HeartPulse,
  KeyRound,
  LayoutDashboard,
  Layers,
  LogOut,
  Menu,
  PanelLeft,
  Send,
  Settings2,
  Users,
  Webhook,
  X,
  type LucideIcon,
} from "lucide-react";
import { signOut } from "../api";
import { ErrorBox, Logo, Loading } from "../components/ui";
import { useSession } from "./Auth";
import { Admin } from "./Admin";
import { Workspace } from "./Workspace";

import { Avatar, Keys, Settings, useProfile } from "./Account";
import { Billing, Insights } from "./Insights";
import { Playground } from "./Playground";

const groups: [string, [string, string, LucideIcon][]][] = [
  [
    "Workspace",
    [
      ["", "Overview", LayoutDashboard],
      ["insights", "Insights", ChartNoAxesCombined],
      ["endpoints", "Endpoints", Webhook],
      ["events", "Events", Braces],
      ["deliveries", "Deliveries", Send],
    ],
  ],
  [
    "Tools & account",
    [
      ["playground", "Playground", FlaskConical],
      ["keys", "API Keys", KeyRound],
      ["billing", "Billing", CreditCard],
      ["settings", "Settings", Settings2],
    ],
  ],
  [
    "Administration",
    [
      ["admin/users", "Users", Users],
      ["admin", "System Overview", Gauge],
      ["admin/deliveries", "All deliveries", Send],
      ["admin/queue", "Job Queue", Layers],
      ["admin/health", "System Health", HeartPulse],
    ],
  ],
];

export function Console({ preview = false }: { preview?: boolean }) {
  const tour = useRef<TourControl>(null);
  const session = useSession(!preview);
  const context = { preview, uid: preview ? "demo" : (session.data?.sub ?? "") };
  const profile = useProfile(context);
  const logout = useMutation({ mutationFn: signOut });
  const { pathname, search } = useLocation();
  const base = preview ? "/preview" : "/console";
  const path = pathname.slice(base.length + 1);
  const [compact, setCompact] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [menu, setMenu] = useState(false);
  const admin = !preview && session.data?.role === "admin";
  const items = groups.slice(0, admin ? 3 : 2);
  const title = items.flatMap((g) => g[1]).find((i) => i[0] === path)?.[1];
  useEffect(() => {
    setMobile(false);
    setMenu(false);
  }, [pathname]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobile(false);
        setMenu(false);
      }
    };
    document.addEventListener("keydown", esc);
    return () => document.removeEventListener("keydown", esc);
  }, []);
  useEffect(() => {
    document.title = (title || "Console") + " · Relay";
    return () => {
      document.title = "Relay";
    };
  }, [title]);
  if (!preview) {
    if (session.isLoading) return <Loading />;
    if (session.error && !session.data)
      return (
        <div className="center flex-col">
          <Logo />
          <ErrorBox error={session.error} retry={() => session.refetch()} />
          <Link className="textlink" to="/preview">
            Explore sample data
          </Link>
        </div>
      );
    if (!session.data) return <Navigate replace to="/login" state={{ from: pathname + search }} />;
  }
  if (!title) return <Navigate to={base} replace />;
  return (
    <div className={"console " + (compact ? "compact " : "") + (mobile ? "open" : "")}>
      {mobile && (
        <button aria-label="Close sidebar" className="scrim" onClick={() => setMobile(false)} />
      )}
      <aside>
        <div className="between">
          <Logo />
          <button className="mobile iconbtn" aria-label="Close" onClick={() => setMobile(false)}>
            <X />
          </button>
        </div>
        {items.map(([group, links]) => (
          <nav key={group}>
            <small>{group}</small>
            {links.map(([target, label, Icon]) => (
              <NavLink
                key={target}
                end
                className={target === path ? "navitem active" : "navitem"}
                to={base + (target ? "/" + target : "")}
                title={label}
              >
                <Icon />
                <span>{label}</span>
              </NavLink>
            ))}
          </nav>
        ))}
        <Link className="navitem mt-auto" title="Documentation" to="/docs">
          <BookOpen />
          <span>Documentation</span>
        </Link>
      </aside>
      <div className="min-w-0">
        <header className="bar between">
          <div className="flex gap-3 items-center">
            <button
              className="iconbtn desktop"
              aria-label="Toggle sidebar"
              onClick={() => setCompact(!compact)}
            >
              <PanelLeft />
            </button>
            <button
              className="iconbtn mobile"
              aria-label="Show sidebar"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <span className="subtle desktop workspace-name">
              {path.startsWith("admin")
                ? "Administration"
                : (profile.data?.workspace ?? "Workspace")}
            </span>
            <ChevronRight className="desktop" />
            {title}
          </div>
          <div className="bar-actions">
            <button
              className="textlink replay-tour"
              aria-label="Replay tour"
              title="Replay tour"
              onClick={() => tour.current?.start()}
            >
              <Compass />
              <span className="desktop">Tour</span>
            </button>
            {preview ? (
              <Link className="textlink" to="/register">
                Get started <ChevronRight />
              </Link>
            ) : (
              <div
                className="relative"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false);
                }}
              >
                <button
                  aria-label="Account menu"
                  className="account"
                  aria-expanded={menu}
                  onClick={() => setMenu(!menu)}
                >
                  {profile.data ? (
                    <>
                      <Avatar profile={profile.data} />
                      <span className="desktop account-name">{profile.data.name}</span>
                    </>
                  ) : (
                    <CircleUserRound />
                  )}
                  <ChevronDown />
                </button>
                {menu && (
                  <div className="menu">
                    <small>
                      {session.data?.role} · {session.data?.sub.slice(0, 8)}
                    </small>
                    <Link to="/console/billing" onClick={() => setMenu(false)}>
                      Billing
                    </Link>
                    <Link to="/console/settings" onClick={() => setMenu(false)}>
                      Settings
                    </Link>
                    <button onClick={() => logout.mutate()} disabled={logout.isPending}>
                      <LogOut />
                      Sign out
                    </button>
                    <ErrorBox error={logout.error} />
                  </div>
                )}
              </div>
            )}
          </div>
        </header>
        {preview && (
          <div className="banner">
            Demo workspace · Sample data. <Link to="/login">Sign in</Link>
          </div>
        )}
        <main className="workspace" key={path}>
          <Walkthrough
            key={context.uid}
            uid={context.uid}
            path={path}
            title={title}
            control={tour}
          />
          {path === "settings" ? (
            <Settings {...context} />
          ) : path === "keys" ? (
            <Keys {...context} />
          ) : path === "insights" ? (
            <Insights {...context} />
          ) : path === "billing" ? (
            <Billing {...context} />
          ) : path === "playground" ? (
            <Playground {...context} />
          ) : path.startsWith("admin") && admin ? (
            <Admin title={title} path={path} />
          ) : (
            <Workspace
              title={title}
              path={path}
              preview={preview}
              session={preview ? undefined : (session.data ?? undefined)}
            />
          )}
        </main>
      </div>
    </div>
  );
}
