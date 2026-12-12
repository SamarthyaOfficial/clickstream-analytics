import { useEffect, useMemo, useRef, useState } from "react";
import { useApi } from "../api";
import { PageHeader, Card, Empty, BarList } from "../components/ui";
import HeatCanvas from "../components/HeatCanvas";

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

export default function Heatmap({ site, go }) {
  const { data: pages } = useApi(`/api/pages?site_id=${site}`, 15000);
  const [page, setPage] = useState(null);
  const [preview, setPreview] = useState(true);

  const current = page || pages?.[0]?.page_url || null;
  const pageInfo = pages?.find((p) => p.page_url === current);
  const { data: clicks } = useApi(current ? `/api/clicks?site_id=${site}&page_url=${encodeURIComponent(current)}` : null, 10000);

  // measure the available width so the page preview and the overlay stay aligned
  const wrap = useRef(null);
  const [W, setW] = useState(0);
  useEffect(() => {
    if (!wrap.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.floor(e.contentRect.width)));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, [current]);

  const geo = useMemo(() => {
    const list = clicks || [];
    const pws = list.map((c) => c.pw).filter(Boolean);
    const phs = list.map((c) => c.ph).filter(Boolean);
    const pw0 = pws.length ? median(pws) : 1440;
    const ph0 = Math.min(phs.length ? Math.max(...phs) : 900, 6000);
    return { pw0, ph0 };
  }, [clicks]);

  const scale = W && geo.pw0 ? W / geo.pw0 : 1;
  const H = Math.round(geo.ph0 * scale);
  const points = useMemo(
    () => (clicks || []).map((c) => ({ x: (c.x / (c.pw || 1440)) * geo.pw0 * scale, y: c.y * scale })),
    [clicks, geo, scale]
  );
  const labelRows = useMemo(() => {
    const m = {};
    (clicks || []).forEach((c) => { const k = c.label || c.el_text || c.selector || "(unlabeled)"; m[k] = (m[k] || 0) + 1; });
    return Object.entries(m).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([label, value]) => ({ label, value }));
  }, [clicks]);

  const previewSrc = pageInfo?.origin && preview ? `${pageInfo.origin}${current}?cs_preview=1` : null;

  if (pages && pages.length === 0) {
    return (
      <>
        <PageHeader title="Heatmap" subtitle="See exactly where visitors click on a page." />
        <Empty title="No clicks recorded yet" action={<button className="btn" onClick={() => go("setup")}>Set up tracking</button>}>
          Once the tracker records clicks on a page, they're drawn here as a heat overlay on that page.
        </Empty>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Heatmap" subtitle="Warmer colours = more clicks. Pick a page to see where visitors click on it.">
        <select className="input" value={current || ""} onChange={(e) => setPage(e.target.value)} aria-label="Page">
          {(pages || []).map((p) => (
            <option key={p.page_url} value={p.page_url}>{p.page_url} — {p.clicks} clicks</option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={preview} onChange={(e) => setPreview(e.target.checked)} /> Show page behind
        </label>
      </PageHeader>

      <div className="split heat-split">
        <Card title={current || "Page"} hint={`${clicks?.length ?? 0} clicks`}>
          <div ref={wrap} className="heat-stage" style={{ height: H || 400 }}>
            {previewSrc && W > 0 && (
              <iframe
                title="Page preview"
                src={previewSrc}
                name="cs-preview"
                tabIndex={-1}
                className="heat-frame"
                style={{ width: geo.pw0, height: geo.ph0, transform: `scale(${scale})` }}
              />
            )}
            {W > 0 && <HeatCanvas width={W} height={H} points={points} />}
          </div>
          <div className="legend"><span>Fewer clicks</span><i /><span>More clicks</span></div>
          {!pageInfo?.origin && <div className="muted small" style={{ marginTop: 10 }}>No page address recorded for this page, so it's shown on a plain grid.</div>}
          {previewSrc && <div className="muted small" style={{ marginTop: 10 }}>If the page behind is blank, that site blocks being shown in a frame, or it isn't reachable from here. The heat is still accurate.</div>}
        </Card>

        <Card title="What was clicked" hint="On this page">
          <BarList rows={labelRows} />
        </Card>
      </div>
    </>
  );
}
