import { useEffect, useState } from "react";
import { LayoutDashboard, Route, Flame, Rocket, Activity, Sun, Moon } from "lucide-react";
import { useApi } from "./api";
import { timeAgo } from "./lib";
import Overview from "./views/Overview";
import Sessions from "./views/Sessions";
import Heatmap from "./views/Heatmap";
import Setup from "./views/Setup";

const NAV = [
  { key: "overview", label: "Overview", icon: LayoutDashboard, hint: "Key numbers" },
  { key: "sessions", label: "Sessions", icon: Route, hint: "Visitor journeys" },
  { key: "heatmap", label: "Heatmap", icon: Flame, hint: "Where people click" },
  { key: "setup", label: "Get started", icon: Rocket, hint: "Add tracking" },
];
const RANGES = [{ d: 1, l: "24h" }, { d: 7, l: "7d" }, { d: 30, l: "30d" }, { d: 90, l: "90d" }];

// tiny hash router so a refresh keeps you on the same page
const read = () => (NAV.some((n) => n.key === window.location.hash.slice(1)) ? window.location.hash.slice(1) : "overview");

export default function App() {
  const [view, setView] = useState(read);
  const [site, setSite] = useState(() => localStorage.getItem("cs_site") || "demo");
  const [days, setDays] = useState(() => Number(localStorage.getItem("cs_days")) || 30);
  const [theme, setTheme] = useState(() => document.documentElement.getAttribute("data-theme") || "light");
  const { data: sites } = useApi("/api/sites", 15000);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const id = setInterval(() => setNow(Date.now()), 15000); return () => clearInterval(id); }, []);

  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => localStorage.setItem("cs_site", site), [site]);
  useEffect(() => localStorage.setItem("cs_days", String(days)), [days]);
  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("cs_theme", theme);
  }, [theme]);

  const go = (v) => window.location.assign(`#${v}`);
  const siteIds = Array.from(new Set(["demo", ...(sites || []).map((s) => s.site_id), site]));
  const last = sites?.find((s) => s.site_id === site)?.last;
  const live = last && now - new Date(last).getTime() < 5 * 60 * 1000;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><div className="brand-mark"><Activity size={16} /></div><span>ClickStream</span></div>
        <nav>
          {NAV.map((n) => (
            <button key={n.key} className={`nav-item ${view === n.key ? "active" : ""}`} onClick={() => go(n.key)}>
              <n.icon size={17} />
              <span>{n.label}<small>{n.hint}</small></span>
            </button>
          ))}
        </nav>
        <div className="side-foot">Records visits on your site and shows what people do.</div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="top-group">
            <label className="site-picker">
              Site
              <select value={site} onChange={(e) => setSite(e.target.value)}>
                {siteIds.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <span className={`live ${live ? "on" : ""}`} title="Time of the most recent tracked event">
              <span className="dot" />{last ? (live ? "Live" : `Last event ${timeAgo(last)}`) : "No events yet"}
            </span>
          </div>
          <div className="top-group">
            {view === "overview" && (
              <div className="seg" role="group" aria-label="Date range">
                {RANGES.map((r) => (
                  <button key={r.d} className={days === r.d ? "on" : ""} onClick={() => setDays(r.d)}>{r.l}</button>
                ))}
              </div>
            )}
            <button className="icon-btn" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} aria-label="Toggle dark mode" title="Toggle dark mode">
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <main className="content">
          {view === "overview" && <Overview site={site} days={days} go={go} />}
          {view === "sessions" && <Sessions site={site} go={go} />}
          {view === "heatmap" && <Heatmap site={site} go={go} />}
          {view === "setup" && <Setup site={site} setSite={(s) => { setSite(s); go("overview"); }} />}
        </main>
      </div>
    </div>
  );
}
