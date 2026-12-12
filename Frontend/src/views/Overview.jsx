import { Users, MousePointerClick, Timer, LogOut } from "lucide-react";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { useApi, API } from "../api";
import { fmtDuration, fmtNum } from "../lib";
import { PageHeader, Card, Stat, Empty, BarList } from "../components/ui";

export default function Overview({ site, go }) {
  const { data, loading, error } = useApi(`/api/stats?site_id=${site}&days=30`, 10000);

  if (error && !data) {
    return (
      <>
        <PageHeader title="Overview" subtitle="A summary of how visitors use your site." />
        <Empty title="Can't reach the API">
          The dashboard is trying <code>{API}</code>. If you run locally, start the backend (<code>npm run dev</code>).
          The hosted API sleeps on the free tier, so the first request can take ~30s.
        </Empty>
      </>
    );
  }
  if (!data) return <PageHeader title="Overview" subtitle={loading ? "Loading…" : ""} />;

  const t = data.totals;
  if (t.events === 0) {
    return (
      <>
        <PageHeader title="Overview" subtitle="A summary of how visitors use your site." />
        <Empty
          title={`No data for “${site}” yet`}
          action={<button className="btn" onClick={() => go("setup")}>Set up tracking</button>}
        >
          Add the tracking snippet to a page (or use the built-in demo shop), click around, and this page fills in live.
        </Empty>
      </>
    );
  }

  const chart = data.timeline.map((r) => ({
    label: new Date(r.t).toLocaleString([], data.unit === "hour" ? { hour: "numeric" } : { month: "short", day: "numeric" }),
    Events: r.events, Sessions: r.sessions,
  }));
  const bounce = t.sessions ? Math.round((t.bounced / t.sessions) * 100) : 0;

  return (
    <>
      <PageHeader title="Overview" subtitle={`What visitors did on “${site}” in the last ${data.days} days. Updates every 10 seconds.`} />

      <div className="stats">
        <Stat icon={Users} label="Sessions" value={fmtNum(t.sessions)} note="One session = one visit" />
        <Stat icon={MousePointerClick} label="Clicks" value={fmtNum(t.clicks)} note={`${fmtNum(t.events)} events in total`} />
        <Stat icon={Timer} label="Avg. visit length" value={fmtDuration(t.avgDurationMs)} note="First to last action" />
        <Stat icon={LogOut} label="Single-action visits" value={`${bounce}%`} note="Left after one event" />
      </div>

      <Card title="Activity over time" hint="Events and visits">
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <defs>
              <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4f46e5" stopOpacity={0.25} />
                <stop offset="100%" stopColor="#4f46e5" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#eef0f4" vertical={false} />
            <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#8b93a5" }} tickLine={false} axisLine={false} />
            <YAxis tick={{ fontSize: 11, fill: "#8b93a5" }} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip />
            <Area type="monotone" dataKey="Events" stroke="#4f46e5" strokeWidth={2} fill="url(#g1)" />
            <Area type="monotone" dataKey="Sessions" stroke="#0d9488" strokeWidth={2} fill="none" />
          </AreaChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid-2">
        <Card title="What visitors do first" hint="First click or action per visit">
          <BarList rows={data.firstAction.map((r) => ({ label: r.label, value: r.sessions }))} total={t.sessions} />
        </Card>
        <Card title="Most clicked elements" hint="Across all pages">
          <BarList rows={data.topElements.map((r) => ({ label: r.label, value: r.clicks }))} />
        </Card>
        <Card title="Top pages" hint="By page views">
          <BarList rows={data.topPages.map((r) => ({ label: r.page_url, value: r.views }))} />
        </Card>
        <Card title="How far visitors scroll" hint="Share of visits reaching each depth">
          <BarList
            rows={data.scroll.map((r) => ({ label: `${r.depth}% of the page`, value: Math.min(100, Math.round((r.sessions / t.sessions) * 100)) }))}
            unit="%"
          />
        </Card>
      </div>
    </>
  );
}
