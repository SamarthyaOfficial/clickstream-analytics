import { useState } from "react";
import { Eye, MousePointerClick, ArrowDownToLine, Zap } from "lucide-react";
import { useApi } from "../api";
import { fmtDuration, timeAgo } from "../lib";
import { PageHeader, Card, Empty } from "../components/ui";

function describe(e) {
  switch (e.event_type) {
    case "page_view": return { icon: Eye, tone: "blue", text: <>Opened <b>{e.page_url}</b></> };
    case "click":
      return {
        icon: MousePointerClick, tone: "indigo",
        text: e.label || e.el_text
          ? <>Clicked <b>{e.label || e.el_text}</b>{e.el_tag ? <span className="muted"> ({e.el_tag})</span> : null}</>
          : <>Clicked at ({e.x}, {e.y})</>,
      };
    case "scroll": return { icon: ArrowDownToLine, tone: "teal", text: <>Scrolled to <b>{e.scroll_depth}%</b> of the page</> };
    default:
      return {
        icon: Zap, tone: "amber",
        text: <>Event <b>{e.name}</b>{e.props ? <span className="muted"> {JSON.stringify(e.props)}</span> : null}</>,
      };
  }
}

function Journey({ id }) {
  const { data, loading } = useApi(`/api/sessions/${encodeURIComponent(id)}/events`);
  if (loading || !data) return <div className="muted small">Loading journey…</div>;
  const t0 = new Date(data[0]?.timestamp).getTime();
  return (
    <ol className="timeline">
      {data.map((e) => {
        const d = describe(e);
        return (
          <li key={e._id}>
            <span className={`tl-dot tone-${d.tone}`}><d.icon size={14} /></span>
            <div className="tl-body">
              <div>{d.text}</div>
              <div className="muted small">+{((new Date(e.timestamp).getTime() - t0) / 1000).toFixed(1)}s</div>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export default function Sessions({ site, go }) {
  const { data: sessions, loading } = useApi(`/api/sessions?site_id=${site}`, 15000);
  const [selected, setSelected] = useState(null);

  return (
    <>
      <PageHeader title="Sessions" subtitle="Each row is one visit. Select one to replay the exact steps that visitor took, in order." />
      {!loading && sessions && sessions.length === 0 ? (
        <Empty title="No sessions yet" action={<button className="btn" onClick={() => go("setup")}>Set up tracking</button>}>
          Sessions appear as soon as the tracker records a visit.
        </Empty>
      ) : (
        <div className="split">
          <Card title="Visits" hint="Newest first">
            <ul className="list">
              {(sessions || []).map((s) => (
                <li key={s._id}>
                  <button className={`row-btn ${selected === s._id ? "active" : ""}`} onClick={() => setSelected(s._id)}>
                    <div className="row-main">
                      <span className="mono">{s._id.replace("sess-", "").slice(0, 16)}</span>
                      <span className="muted small">{timeAgo(s.start)}</span>
                    </div>
                    <div className="row-meta">
                      <span className="pill">{s.eventCount} events</span>
                      <span className="pill">{s.clicks} clicks</span>
                      <span className="pill">{s.pageCount} {s.pageCount === 1 ? "page" : "pages"}</span>
                      <span className="pill">{fmtDuration(s.durationMs)}</span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="Visitor journey" hint={selected ? "Step by step" : undefined}>
            {selected ? <Journey id={selected} /> : <div className="muted">Select a visit on the left to see what the visitor did.</div>}
          </Card>
        </div>
      )}
    </>
  );
}
