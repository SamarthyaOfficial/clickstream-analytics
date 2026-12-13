import { useState } from "react";
import { Copy, Check, ExternalLink, CircleDot } from "lucide-react";
import { API, useApi } from "../api";
import { timeAgo } from "../lib";
import { PageHeader, Card } from "../components/ui";

export default function Setup({ site, setSite }) {
  const [name, setName] = useState(site);
  const [copied, setCopied] = useState(false);
  const clean = name.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40) || "my-site";
  const snippet = `<script src="${API}/tracker.js" data-site="${clean}" async></script>`;
  const { data: sites } = useApi("/api/sites", 4000);
  const mine = sites?.find((s) => s.site_id === clean);

  function copy() {
    navigator.clipboard.writeText(snippet).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500); });
  }

  return (
    <>
      <PageHeader title="Get started" subtitle="Three steps. No server or file setup on your machine." />

      <div className="steps">
        <Card title="1 · Name your site" hint="Keeps data from different sites apart">
          <input className="input wide" value={name} onChange={(e) => setName(e.target.value)} placeholder="my-site" aria-label="Site name" />
        </Card>

        <Card title="2 · Add the snippet" hint="Paste before </body> on every page you want to track">
          <pre className="code">{snippet}</pre>
          <button className="btn" onClick={copy}>
            {copied ? <><Check size={15} /> Copied</> : <><Copy size={15} /> Copy snippet</>}
          </button>
          <p className="muted small" style={{ marginTop: 12 }}>
            It records page views, clicks, scroll depth and your own events via <code>clickstream.track("add_to_cart", {"{ item: 'Cap' }"})</code>.
            Add <code>data-track="Name"</code> to an element to give it a readable name in reports. It never reads what visitors type.
          </p>
        </Card>

        <Card title="3 · Generate some data" hint="No site of your own yet?">
          <p className="muted">The built-in demo shop already has the tracker installed (site name <code>demo</code>). Open it, click around, scroll, then come back.</p>
          <a className="btn secondary" href={`${API}/demo`} target="_blank" rel="noreferrer">Open demo shop <ExternalLink size={14} /></a>
        </Card>

        <Card title="Connection status">
          <div className="status">
            <CircleDot size={16} className={mine ? "ok" : "wait"} />
            {mine ? (
              <span>Receiving data for <b>{clean}</b> — {mine.events} events, last {timeAgo(mine.last)}.{" "}
                <button className="link" onClick={() => setSite(clean)}>View dashboard</button></span>
            ) : (
              <span>Waiting for the first event from <b>{clean}</b>… (checking every few seconds)</span>
            )}
          </div>
        </Card>
      </div>
    </>
  );
}
