import { Fragment, useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PlateMark from "./PlateMark";
import NavIcon from "./NavIcon";
import CommandBar from "./CommandBar";
import MemberTabBar from "./MemberTabBar";
import PrCelebration from "./PrCelebration";
import ModeToggle from "./ModeToggle";
import AssistantPanel from "./AssistantPanel";
import MemberDrawer from "./MemberDrawer";
import useColorMode from "../hooks/useColorMode";
import AnnouncementBanner from "./AnnouncementBanner";
import { PULSE, TRAINER_PULSE } from "./pulseConfig";
import SidebarToggle from "./SidebarToggle";
import PageBar from "./PageBar";

const NAV = {
  admin: [
    { to: "/admin", label: "Dashboard", end: true, group: "Overview" },
    { to: "/admin/members", label: "Members", group: "People" },
    { to: "/admin/trainers", label: "Trainers" },
    { to: "/admin/enquiries", label: "Enquiries" },
    { to: "/admin/plans", label: "Plans", group: "Gym" },
    { to: "/admin/attendance", label: "Attendance" },
    { to: "/admin/peak-hours", label: "Peak hours" },
    { to: "/admin/payments", label: "Payments", group: "Money" },
    { to: "/admin/expenses", label: "Expenses" },
    { to: "/admin/finance", label: "Finance" },
    { to: "/admin/reports", label: "Reports" },
    { to: "/admin/churn", label: "Churn risk", group: "AI & Insights" },
    { to: "/admin/segments", label: "Member segments" },
    { to: "/admin/assistant", label: "Ask your gym" },
    { to: "/admin/model-lab", label: "AI model lab" },
    { to: "/admin/announcements", label: "Announcements", group: "Communicate" },
  ],
      trainer: [
    { to: "/trainer", label: "Home", end: true, group: "Overview" },
    { to: "/trainer/members", label: "My members", group: "Members" },
    { to: "/trainer/suggestions", label: "AI suggestions", sub: "Lift approvals", group: "Review queue" },
    { to: "/trainer/meal-plans", label: "Meal plans", sub: "Diet approvals" },
    { to: "/trainer/inbox", label: "Priority inbox" },
    { to: "/trainer/exercises", label: "Exercise library" },
    { to: "/trainer/templates", label: "Workout templates" },
  ],
    member: [
    { to: "/member", label: "Home", end: true, group: "Train" },
    { to: "/member/workout", label: "My workout" },
    { to: "/member/exercises", label: "Exercises" },
    { to: "/member/progress", label: "My progress", also: ["/member/attendance", "/member/insights"] },
    { to: "/member/coach", label: "Nova", sub: "AI coach" },
    { to: "/member/meals", label: "Meal plan", group: "Eat" },
    { to: "/member/meal-photo", label: "Meal photo", sub: "AI calorie scan" },
    { to: "/member/crowd", label: "Gym crowd", group: "Gym" },
    { to: "/member/assistant", label: "Pulse", sub: "Ask anything" },
    { to: "/member/profile", label: "My profile", group: "Account" },
    { to: "/member/attendance", label: "My attendance", hidden: true },
    { to: "/member/insights", label: "My insights", hidden: true },
  ],
};

export default function Layout() {
  const { user, profile, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const [open, setOpen] = useState(false);
  const [mode, toggleMode] = useColorMode();
  const isMember = user.role === "member";
  const isAdmin = user.role === "admin";
  const roleLabel = isAdmin ? "Admin" : user.role === "trainer" ? "Trainer" : "Member";
  const displayName = profile?.name || user.email;


    // desktop: the sidebar can be folded away, and the choice is remembered on this device
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem("gympro_sidebar") === "closed"; } catch { return false; }
  });
  const toggleSidebar = () => {
    setCollapsed((c) => {
      try { localStorage.setItem("gympro_sidebar", c ? "open" : "closed"); } catch { /* private mode: just do not remember */ }
      return !c;
    });
  };

  // members get Iron Night (always dark). Admin and trainer get Clean Pro, light or dark by their choice.
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = isMember ? "iron" : "clean";
    if (!isMember && mode === "dark") root.dataset.mode = "dark";
    else delete root.dataset.mode;
    return () => {
      root.dataset.theme = "clean";
      delete root.dataset.mode;
    };
  }, [isMember, mode]);

  const signOut = () => {
    logout();
    navigate("/login", { replace: true });
  };

  return (
    <div className={`shell${isMember ? " has-tabbar" : ""}${collapsed ? " collapsed" : ""}`}>
      <header className="topbar">
        <SidebarToggle onClick={() => setOpen(true)} expanded={open} label="Open menu" />
          
        
        <span className="brand small">
          <PlateMark size={24} /> GymPro
        </span>
      </header>

      {open && <div className="scrim" onClick={() => setOpen(false)} />}

      <aside className={`sidebar${open ? " open" : ""}`}>
          <div className="sidebar-head">
          <div className="brand">
            <PlateMark size={32} />
            <span className="brand-text">
              GymPro
              <small>{roleLabel}</small>
            </span>
          </div>
          <SidebarToggle onClick={() => (open ? setOpen(false) : toggleSidebar())} expanded label="Close sidebar" />
        </div>

        <button type="button" className="nav-search" onClick={() => { setOpen(false); window.dispatchEvent(new Event("gympro:command")); }}>
          {isAdmin ? "Search pages or members" : "Search pages"} <kbd>Ctrl K</kbd>
        </button>

                <nav className="nav" onClick={() => setOpen(false)}>
          {NAV[user.role]
            .filter((item) => !item.hidden)
            .map((item) => (
              <Fragment key={item.to}>
                {item.group && <div className="nav-group">{item.group}</div>}
                <NavLink
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => (isActive || item.also?.some((p) => pathname.startsWith(p)) ? "active" : "")}
                >
                  <NavIcon to={item.to} />
                  {item.sub ? (
                    <span className="nav-label">
                      {item.label}
                      <small>{item.sub}</small>
                    </span>
                  ) : (
                    item.label
                  )}
                </NavLink>
              </Fragment>
            ))}
        </nav>

        <div className="who">
          <div className="who-row">
            <span className="avatar" aria-hidden="true">{String(displayName).trim().charAt(0).toUpperCase()}</span>
            <span className="who-text">
              <strong>{displayName}</strong>
              <span>{isAdmin ? "Gym owner" : roleLabel}</span>
            </span>
          </div>
          {!isMember && <ModeToggle mode={mode} onToggle={toggleMode} />}
          <button className="btn light" onClick={signOut}>
            Log out
          </button>
        </div>
      </aside>

        <SidebarToggle className="open-btn" onClick={toggleSidebar} expanded={false} label="Open sidebar" />

      <main className="main">
        <PageBar items={NAV[user.role]} name={displayName} role={roleLabel} onLogout={signOut} mode={mode} onToggleMode={!isMember ? toggleMode : null} />
        {!isAdmin && <AnnouncementBanner />}
        <Outlet />
      </main>

      {isMember && <MemberTabBar onMore={() => setOpen(true)} />}
      {isMember && <PrCelebration />}
      {isAdmin && <AssistantPanel items={NAV.admin} />}
      {isMember && <AssistantPanel items={NAV.member} {...PULSE} />}
      {user.role === "trainer" && <AssistantPanel items={NAV.trainer} {...TRAINER_PULSE} />}
      {isAdmin && <MemberDrawer />}
      <CommandBar items={NAV[user.role]} onLogout={signOut} members={isAdmin} />
    </div>
  );
}