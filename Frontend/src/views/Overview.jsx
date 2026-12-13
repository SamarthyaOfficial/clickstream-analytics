import { Users, MousePointerClick, Timer, LogOut } from "lucide-react";
import { ComposedChart, Bar, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, Legend } from "recharts";
import { useApi, API } from "../api";
import { fmtDuration, fmtNum } from "../lib";
import { PageHeader, Card, Stat, Empty, BarList, Skeleton } from "../components/ui";

const TICK = { fontSize: 11, fill: "var(--faint)" };

function Loading() {
  return (
    <>
      <div className="stats">
        {[0, 1, 2, 3].map((i) => <div className="stat" key={i}><Skeleton h={12} w="50%" /><Skeleton h={30} w="40%" style={{ margin: "12px 0" }} /><Skeleton h={10} w="70%" /></div>)}
      </div>
      <Card><Skeleton h={240} /></Card>
      <div className="grid-2">
        {[0, 1].map((i) => <Card key={i}><Skeleton h={12} w="40%" style={{ marginBottom: 18 }} /><Skeleton h={9} style={{ marginBottom: 16 }} /><Skeleton h={9} style={{ marginBottom: 16 }} /><Skeleton h={9} /></Card>)}
      </div>
    </>
  );
}

export default function Overview({ site, days, go }) {
  const { data, loading, error } = useApi(`/api/stats?site_id=${site}&days=${days}`, 10000);
  const rangeLabel = days === 1 ? "24 hours" : `${days} days`;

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
  if (!data) {
    return (<><PageHeader title="Overview" subtitle={loading ? "Loading…" : ""} /><Loading /></>);
  }

  const t = data.totals;
  if (t.events === 0) {
    return (
      <>
        <PageHeader title="Overview" subtitle="A summary of how visitors use your site." />
        <Empty
          title={`No data for “${site}” in the last ${rangeLabel}`}
          action={<button className="btn" onClick={() => go("setup")}>Set up tracking</button>}
        >
          Try a longer date range, or add the tracking snippet to a page (the built-in demo shop works too) and this page fills in live.
        </Empty>
      </>
    );
  }

  const chart = data.timeline.map((r) => ({
    label: new Date(r.t).toLocaleString([], data.unit === "hour" ? { hour: "numeric" } : { month: "short", day: "numeric" }),
    Events: r.events, Visits: r.sessions,
  }));
  const bounce = t.sessions ? Math.round((t.bounced / t.sessions) * 100) : 0;

  return (
    <>
      <PageHeader title="Overview" subtitle={`What visitors did on “${site}” in the last ${rangeLabel}. Refreshes every 10 seconds.`} />

      <div className="stats">
        <Stat icon={Users} label="Visits" value={fmtNum(t.sessions)} note="One visit = one session" />
        <Stat icon={MousePointerClick} label="Clicks" value={fmtNum(t.clicks)} note={`${fmtNum(t.events)} events in total`} />
        <Stat icon={Timer} label="Avg. visit length" value={fmtDuration(t.avgDurationMs)} note="First to last action" />
        <Stat icon={LogOut} label="Single-action visits" value={`${bounce}%`} note="Left after one event" />
      </div>

      <Card title="Activity over time" hint="Bars = events, line = visits">
        <ResponsiveContainer width="100%" height={250}>
          <ComposedChart data={chart} margin={{ top: 8, right: 12, bottom: 0, left: -18 }}>
            <CartesianGrid stroke="var(--line)" strokeDasharray="3 4" vertical={false} />
            <XAxis dataKey="label" tick={TICK} tickLine={false} axisLine={{ stroke: "var(--line-strong)" }} />
            <YAxis tick={TICK} tickLine={false} axisLine={false} allowDecimals={false} />
            <Tooltip
              cursor={{ fill: "var(--well)", opacity: 0.6 }}
              contentStyle={{ background: "var(--panel-top)", border: "1px solid var(--line-strong)", borderRadius: 8, boxShadow: "var(--raise)", color: "var(--text)", fontSize: 12.5 }}
              labelStyle={{ color: "var(--muted)" }}
            />
            <Legend iconType="circle" wrapperStyle={{ fontSize: 12, color: "var(--muted)" }} />
            <Bar dataKey="Events" fill="var(--accent)" fillOpacity={0.85} radius={[4, 4, 0, 0]} maxBarSize={36} />
            <Line type="monotone" dataKey="Visits" stroke="var(--teal)" strokeWidth={2.5} dot={chart.length < 16 ? { r: 3, fill: "var(--teal)" } : false} />
          </ComposedChart>
        </ResponsiveContainer>
      </Card>

      <div className="grid-2">
        <Card title="What visitors do first" hint="First click or action per visit">
          <BarList rows={data.firstAction.map((r) => ({ label: r.label, value: r.sessions }))} total={t.sessions} />
        </Card>
        <Card title="Most clicked elements" hint="Across all pages">
          <BarList rows={data.topElements.map((r) => ({ label: r.label, value: r.clicks }))} />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="How engaged visitors are" hint="Share of all visits">
          <BarList
            tone="teal"
            unit="%"
            rows={data.funnel.map((r) => ({ label: r.step, value: t.sessions ? Math.round((r.sessions / t.sessions) * 100) : 0 }))}
          />
        </Card>
        <Card title="How far visitors scroll" hint="Share of visits reaching each depth">
          <BarList
            unit="%"
            rows={data.scroll.map((r) => ({ label: `${r.depth}% of the page`, value: Math.min(100, Math.round((r.sessions / t.sessions) * 100)) }))}
          />
        </Card>
      </div>

      <div className="grid-2">
        <Card title="Top pages" hint="By page views">
          <BarList rows={data.topPages.map((r) => ({ label: r.page_url, value: r.views }))} />
        </Card>
      </div>
    </>
  );
}
