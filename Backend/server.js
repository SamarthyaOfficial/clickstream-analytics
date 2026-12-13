const express = require("express");
const path = require("path");
const cors = require("cors");
const mongoose = require("mongoose");
require("dotenv").config(); // loads Backend/.env (MONGO_URI, PORT)

const Event = require("./event");

const app = express();
const PORT = process.env.PORT || 5000;

// Open CORS on purpose: the tracker runs on other people's websites and must be able to POST events.
app.use(cors());
app.use(express.json({ limit: "200kb", type: ["application/json", "text/plain"] }));

// The tracker script and the built-in demo site are plain static files: no per-machine setup needed.
app.use(express.static(path.join(__dirname, "public"), {
  setHeaders: (res, file) => {
    if (file.endsWith("tracker.js")) res.setHeader("Cache-Control", "public, max-age=300");
  },
}));
app.get("/demo", (req, res) => res.sendFile(path.join(__dirname, "public", "demo.html")));
app.get("/demo/:page", (req, res) => res.sendFile(path.join(__dirname, "public", "demo.html")));

mongoose
  .connect(process.env.MONGO_URI)
  .then(() => console.log("Connected to MongoDB!"))
  .catch((err) => console.log("MongoDB connection error:", err.message));

/* ------------------------------ helpers ------------------------------ */

const str = (v, max) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const num = (v, min = 0, max = 1e6) => (Number.isFinite(v) ? Math.min(Math.max(v, min), max) : undefined);

function cleanSite(v) {
  return typeof v === "string" && /^[a-z0-9_-]{1,40}$/i.test(v) ? v.toLowerCase() : "demo";
}

// Only known fields survive; everything is trimmed/clamped. Returns null for unusable events.
function sanitize(e) {
  if (!e || typeof e !== "object") return null;
  const event_type = ["page_view", "click", "scroll", "custom"].includes(e.event_type) ? e.event_type : null;
  const session_id = str(e.session_id, 100);
  const page_url = str(e.page_url, 500);
  if (!event_type || !session_id || !page_url) return null;

  const out = {
    site_id: cleanSite(e.site_id),
    session_id,
    event_type,
    page_url,
    page_origin: str(e.page_origin, 200),
    page_title: str(e.page_title, 200),
    referrer: str(e.referrer, 300),
    name: str(e.name, 60),
    x: num(e.x), y: num(e.y),
    vw: num(e.vw), vh: num(e.vh), pw: num(e.pw), ph: num(e.ph),
    selector: str(e.selector, 300),
    el_tag: str(e.el_tag, 20),
    el_text: str(e.el_text, 80),
    label: str(e.label, 100),
    scroll_depth: num(e.scroll_depth, 0, 100),
  };
  if (e.props && typeof e.props === "object" && !Array.isArray(e.props) && JSON.stringify(e.props).length <= 1000) {
    out.props = e.props;
  }
  // accept the client's clock only if it is plausible (within the last day, not in the future)
  const t = new Date(e.timestamp).getTime();
  if (Number.isFinite(t) && t <= Date.now() + 60000 && t >= Date.now() - 86400000) out.timestamp = new Date(t);
  return out;
}

// Events recorded before sites existed have no site_id; they belong to "demo".
function siteFilter(site) {
  if (!site) return {};
  const s = cleanSite(site);
  return s === "demo" ? { $or: [{ site_id: "demo" }, { site_id: { $exists: false } }] } : { site_id: s };
}

const wrap = (fn) => async (req, res) => {
  try { await fn(req, res); } catch (err) { res.status(500).json({ error: err.message }); }
};

/* ------------------------------- routes ------------------------------- */

app.get("/", (req, res) => {
  res.send("ClickStream Analytics API is running. Demo site: /demo, tracker: /tracker.js");
});
app.get("/api/health", (req, res) => res.json({ ok: true, db: mongoose.connection.readyState === 1 }));

// POST /api/events — one event, an array of events, or { events: [...] } (the tracker batches)
app.post("/api/events", async (req, res) => {
  try {
    const body = req.body;
    const list = Array.isArray(body) ? body : Array.isArray(body?.events) ? body.events : [body];
    const docs = list.slice(0, 50).map(sanitize).filter(Boolean);
    if (docs.length === 0) return res.status(400).json({ error: "No valid events" });
    await Event.insertMany(docs, { ordered: false });
    res.status(201).json({ saved: docs.length });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET /api/sites — every site that has sent data
app.get("/api/sites", wrap(async (req, res) => {
  const rows = await Event.aggregate([
    { $group: { _id: { $ifNull: ["$site_id", "demo"] }, events: { $sum: 1 }, last: { $max: "$timestamp" } } },
    { $sort: { last: -1 } },
  ]);
  res.json(rows.map((r) => ({ site_id: r._id, events: r.events, last: r.last })));
}));

// GET /api/sessions?site_id= — sessions with a summary of what happened in each
app.get("/api/sessions", wrap(async (req, res) => {
  const sessions = await Event.aggregate([
    { $match: siteFilter(req.query.site_id) },
    {
      $group: {
        _id: "$session_id",
        eventCount: { $sum: 1 },
        clicks: { $sum: { $cond: [{ $eq: ["$event_type", "click"] }, 1, 0] } },
        pages: { $addToSet: "$page_url" },
        start: { $min: "$timestamp" },
        end: { $max: "$timestamp" },
        site_id: { $first: { $ifNull: ["$site_id", "demo"] } },
      },
    },
    { $addFields: { pageCount: { $size: "$pages" }, durationMs: { $subtract: ["$end", "$start"] } } },
    { $project: { pages: 0 } },
    { $sort: { start: -1 } },
    { $limit: 200 },
  ]);
  res.json(sessions);
}));

// GET /api/sessions/:id/events — the ordered journey of one session
app.get("/api/sessions/:id/events", wrap(async (req, res) => {
  res.json(await Event.find({ session_id: req.params.id }).sort({ timestamp: 1 }).limit(2000));
}));

// GET /api/pages?site_id= — pages with click counts (feeds the heatmap page picker)
app.get("/api/pages", wrap(async (req, res) => {
  const rows = await Event.aggregate([
    { $match: siteFilter(req.query.site_id) },
    { $sort: { timestamp: 1 } },
    {
      $group: {
        _id: "$page_url",
        views: { $sum: { $cond: [{ $eq: ["$event_type", "page_view"] }, 1, 0] } },
        clicks: { $sum: { $cond: [{ $eq: ["$event_type", "click"] }, 1, 0] } },
        origin: { $last: "$page_origin" }, // most recent address wins
      },
    },
    { $sort: { clicks: -1 } },
    { $limit: 100 },
  ]);
  res.json(rows.map((r) => ({ page_url: r._id, views: r.views, clicks: r.clicks, origin: r.origin || null })));
}));

// GET /api/clicks?page_url=&site_id= — click events for one page (heatmap)
app.get("/api/clicks", wrap(async (req, res) => {
  const q = { ...siteFilter(req.query.site_id), event_type: "click" };
  if (req.query.page_url) q.page_url = req.query.page_url;
  res.json(await Event.find(q).sort({ timestamp: -1 }).limit(5000));
}));

// GET /api/stats?site_id=&days= — the numbers behind the Overview page
app.get("/api/stats", wrap(async (req, res) => {
  const days = Math.min(Math.max(parseInt(req.query.days) || 30, 1), 365);
  const since = new Date(Date.now() - days * 86400000);
  const match = { ...siteFilter(req.query.site_id), timestamp: { $gte: since } };
  const unit = days <= 2 ? "hour" : "day";
  const labelExpr = { $ifNull: ["$label", { $ifNull: ["$name", { $ifNull: ["$selector", "(unknown element)"] }] }] };

  const [totals, timeline, topElements, firstAction, topPages, scroll] = await Promise.all([
    Event.aggregate([
      { $match: match },
      {
        $group: {
          _id: "$session_id",
          events: { $sum: 1 },
          clicks: { $sum: { $cond: [{ $eq: ["$event_type", "click"] }, 1, 0] } },
          pages: { $addToSet: "$page_url" },
          customs: { $sum: { $cond: [{ $eq: ["$event_type", "custom"] }, 1, 0] } },
          start: { $min: "$timestamp" },
          end: { $max: "$timestamp" },
        },
      },
      {
        $group: {
          _id: null,
          sessions: { $sum: 1 },
          interacted: { $sum: { $cond: [{ $gt: ["$clicks", 0] }, 1, 0] } },
          multiPage: { $sum: { $cond: [{ $gt: [{ $size: "$pages" }, 1] }, 1, 0] } },
          acted: { $sum: { $cond: [{ $gt: ["$customs", 0] }, 1, 0] } },
          events: { $sum: "$events" },
          clicks: { $sum: "$clicks" },
          avgDurationMs: { $avg: { $subtract: ["$end", "$start"] } },
          bounced: { $sum: { $cond: [{ $lte: ["$events", 1] }, 1, 0] } },
        },
      },
    ]),
    Event.aggregate([
      { $match: match },
      { $group: { _id: { $dateTrunc: { date: "$timestamp", unit } }, events: { $sum: 1 }, sessions: { $addToSet: "$session_id" } } },
      { $project: { events: 1, sessions: { $size: "$sessions" } } },
      { $sort: { _id: 1 } },
    ]),
    Event.aggregate([
      { $match: { ...match, event_type: "click" } },
      { $group: { _id: labelExpr, clicks: { $sum: 1 } } },
      { $sort: { clicks: -1 } },
      { $limit: 8 },
    ]),
    // the first thing each visitor DID (a click or a custom event, not just arriving)
    Event.aggregate([
      { $match: { ...match, event_type: { $in: ["click", "custom"] } } },
      { $sort: { timestamp: 1 } },
      { $group: { _id: "$session_id", first: { $first: labelExpr } } },
      { $group: { _id: "$first", sessions: { $sum: 1 } } },
      { $sort: { sessions: -1 } },
      { $limit: 8 },
    ]),
    Event.aggregate([
      { $match: { ...match, event_type: "page_view" } },
      { $group: { _id: "$page_url", views: { $sum: 1 } } },
      { $sort: { views: -1 } },
      { $limit: 8 },
    ]),
    Event.aggregate([
      { $match: { ...match, event_type: "scroll" } },
      { $group: { _id: "$scroll_depth", sessions: { $addToSet: "$session_id" } } },
      { $project: { sessions: { $size: "$sessions" } } },
      { $sort: { _id: 1 } },
    ]),
  ]);

  const t = totals[0] || { sessions: 0, events: 0, clicks: 0, avgDurationMs: 0, bounced: 0, interacted: 0, multiPage: 0, acted: 0 };
  res.json({
    days, unit,
    totals: { sessions: t.sessions, events: t.events, clicks: t.clicks, avgDurationMs: Math.round(t.avgDurationMs || 0), bounced: t.bounced },
    funnel: [
      { step: "Visited", sessions: t.sessions },
      { step: "Clicked something", sessions: t.interacted },
      { step: "Viewed another page", sessions: t.multiPage },
      { step: "Triggered an event", sessions: t.acted },
    ],
    timeline: timeline.map((r) => ({ t: r._id, events: r.events, sessions: r.sessions })),
    topElements: topElements.map((r) => ({ label: r._id, clicks: r.clicks })),
    firstAction: firstAction.map((r) => ({ label: r._id, sessions: r.sessions })),
    topPages: topPages.map((r) => ({ page_url: r._id, views: r.views })),
    scroll: scroll.map((r) => ({ depth: r._id, sessions: r.sessions })),
  });
}));

app.listen(PORT, () => console.log(`Server is running on port ${PORT}`));
