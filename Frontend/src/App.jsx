import { useEffect, useState } from "react";
import { LayoutDashboard, Route, Flame, Rocket, Activity } from "lucide-react";
import { useApi } from "./api";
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

// tiny hash router so a refresh keeps you on the same page
const read = () => (NAV.some((n) => n.key === location.hash.slice(1)) ? location.hash.slice(1) : "overview");

export default function App() {
  const [view, setView] = useState(read);
  const [site, setSite] = useState(() => localStorage.getItem("cs_site") || "demo");
  const { data: sites } = useApi("/api/sites", 15000);

  useEffect(() => {
    const on = () => setView(read());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => localStorage.setItem("cs_site", site), [site]);

  const go = (v) => window.location.assign(`#${v}`);
  const siteIds = Array.from(new Set(["demo", ...(sites || []).map((s) => s.site_id), site]));

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand"><Activity size={20} /> ClickStream</div>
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
          <label className="site-picker">
            Site
            <select value={site} onChange={(e) => setSite(e.target.value)}>
              {siteIds.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </header>
        <main className="content">
          {view === "overview" && <Overview site={site} go={go} />}
          {view === "sessions" && <Sessions site={site} go={go} />}
          {view === "heatmap" && <Heatmap site={site} go={go} />}
          {view === "setup" && <Setup site={site} setSite={(s) => { setSite(s); go("overview"); }} />}
        </main>
      </div>
    </div>
  );
}
