import { Link2 } from "lucide-react";

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      {children && <div className="page-actions">{children}</div>}
    </div>
  );
}

export function Card({ title, hint, children, className = "" }) {
  return (
    <section className={`card ${className}`}>
      {title && (
        <div className="card-head">
          <h2>{title}</h2>
          {hint && <span className="card-hint">{hint}</span>}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, note, icon: Icon }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        {Icon && <Icon size={16} />}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-note">{note}</div>
    </div>
  );
}

export function Empty({ title, children, action }) {
  return (
    <div className="empty">
      <div className="empty-icon"><Link2 size={20} /></div>
      <strong>{title}</strong>
      <p>{children}</p>
      {action}
    </div>
  );
}

// Horizontal bars: rows = [{ label, value }]
export function BarList({ rows, total, unit = "", tone = "" }) {
  if (!rows.length) return <div className="muted small">Nothing recorded yet.</div>;
  const max = unit === "%" ? 100 : Math.max(...rows.map((r) => r.value), 1);
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.label}>
          <div className="bar-row">
            <span className="bar-label" title={r.label}>{r.label}</span>
            <span className="bar-value">
              {r.value}{unit}
              {total ? <em> {Math.round((r.value / total) * 100)}%</em> : null}
            </span>
          </div>
          <div className="bar-track"><div className={`bar-fill ${tone}`} style={{ width: `${(r.value / max) * 100}%` }} /></div>
        </li>
      ))}
    </ul>
  );
}

export function Skeleton({ h = 16, w = "100%", style }) {
  return <div className="skel" style={{ height: h, width: w, ...style }} />;
}
