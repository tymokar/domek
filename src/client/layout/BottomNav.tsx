import { ChartPie, Ellipsis, Repeat2, Wallet } from "lucide-react";

import { NavLink, matchPath, useLocation } from "react-router";

const items = [
  { label: "Wydatki", icon: Wallet, to: "/wydatki" },
  { label: "Cykliczne", icon: Repeat2, to: "/cykliczne" },
  { label: "Statystyki", icon: ChartPie, to: "/statystyki" },
  { label: "Więcej", icon: Ellipsis, to: "/wiecej" },
] as const;

export function BottomNav() {
  const { pathname } = useLocation();

  return (
    <nav className="bottom-nav" aria-label="Główna nawigacja">
      <div className="bottom-nav-items">
        {items.map(({ label, icon: Icon, to }) => (
          <NavLink key={to} to={to} className="nav-item" aria-current={matchPath(to, pathname) ? "page" : "location"}>
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
