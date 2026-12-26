import { useNavigate } from "react-router-dom";
import { logout } from "../auth";

export function currentUser() {
  try { return JSON.parse(localStorage.getItem("user") || "{}") || {}; } catch { return {}; }
}

export function initialsOf(name) {
  const parts = String(name || "").trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase() || "?";
}

export function fullName(u) {
  return `${u.first_name ?? u.firstName ?? ""} ${u.last_name ?? u.lastName ?? ""}`.trim();
}

/** Top bar shared by every signed-in page. `links` = [{label, to}] ; `active` = the current label. */
export function AppNav({ links = [], active }) {
  const navigate = useNavigate();
  return (
    <nav className="cs-nav" aria-label="Main">
      <span className="cs-logo">Code<span>Sense</span></span>
      <div className="cs-nav__links">
        {links.map((l) => (
          <button key={l.label} className={`cs-nav__link${l.label === active ? " is-active" : ""}`}
            aria-current={l.label === active ? "page" : undefined} onClick={() => navigate(l.to)}>{l.label}</button>
        ))}
      </div>
      <div className="cs-nav__user">
        <button className="cs-nav__logout" onClick={logout}>Log out</button>
      </div>
    </nav>
  );
}

export function RiskBadge({ level }) {
  if (!level) return <span className="cs-badge cs-badge--plain">Not scored</span>;
  return <span className={`cs-badge cs-badge--${level.toLowerCase()}`}>{level}</span>;
}

export function Loading({ text = "Loading…" }) {
  return <div className="cs-loading" role="status"><div><div className="cs-spin" />{text}</div></div>;
}
