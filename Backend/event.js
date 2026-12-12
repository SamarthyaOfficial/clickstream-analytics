const mongoose = require("mongoose");

// One document per tracked user action. Sessions are derived by grouping on session_id.
const eventSchema = new mongoose.Schema({
  // which website this event came from (the data-site attribute of the tracker snippet)
  site_id:    { type: String, default: "demo", index: true },
  session_id: { type: String, required: true, index: true },
  event_type: { type: String, required: true, enum: ["page_view", "click", "scroll", "custom"] },
  name:       { type: String },                       // custom events: "add_to_cart", "search", ...
  props:      { type: mongoose.Schema.Types.Mixed },  // custom events: small, non-identifying details

  page_url:    { type: String, required: true },      // path, e.g. "/demo"
  page_origin: { type: String },                      // e.g. "https://example.com" (lets the heatmap preview the page)
  page_title:  { type: String },
  referrer:    { type: String },
  timestamp:   { type: Date, default: Date.now, index: true },

  // clicks: PAGE coordinates (include scroll offset), plus the sizes needed to scale them later
  x: { type: Number },
  y: { type: Number },
  vw: { type: Number }, vh: { type: Number },         // viewport size
  pw: { type: Number }, ph: { type: Number },         // full document size

  // what was clicked
  selector: { type: String },                         // short CSS path
  el_tag:   { type: String },
  el_text:  { type: String },                         // trimmed visible text (never from inputs)
  label:    { type: String },                         // data-track value if present, else readable fallback

  // scroll events
  scroll_depth: { type: Number },                     // 25 / 50 / 75 / 100
});

eventSchema.index({ site_id: 1, event_type: 1, page_url: 1 });
eventSchema.index({ site_id: 1, timestamp: -1 });

module.exports = mongoose.model("Event", eventSchema);
