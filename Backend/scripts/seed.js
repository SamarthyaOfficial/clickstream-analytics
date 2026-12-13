/*
 * Fills the database with realistic demo traffic for the built-in /demo shop, so the dashboard
 * and heatmap have something to show. Click positions are measured from the real demo page.
 *
 *   npm run seed                 add ~400 sessions over the last 14 days
 *   npm run seed -- --reset      remove previous seeded sessions first
 *   npm run seed -- --count=800  choose how many sessions
 *
 * Safety: it only writes to a local database unless you pass --force. Seeded sessions are all
 * prefixed "seed-" so --reset removes exactly those and nothing else.
 */
const mongoose = require("mongoose");
require("dotenv").config();
const Event = require("../event");

const args = process.argv.slice(2);
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.split("=")[1] : d; };

const uri = process.env.MONGO_URI;
if (!uri) { console.error("MONGO_URI is not set (see Backend/.env.example)."); process.exit(1); }
const isLocal = /(localhost|127\.0\.0\.1|\[::1\])/.test(uri);
if (!isLocal && !flag("force")) {
  console.error("MONGO_URI is not a local database. Seeding would add fake data to it.\nRe-run with --force if you really mean it.");
  process.exit(1);
}

// small deterministic PRNG so the demo data looks the same every time
let seed = 20261212;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
const weighted = (pairs) => { let r = rnd() * pairs.reduce((s, p) => s + p[1], 0); for (const [v, w] of pairs) if ((r -= w) <= 0) return v; return pairs[0][0]; };
const jit = (n) => (rnd() - 0.5) * n;

/* --- element positions measured on the real demo page (dx = centre offset from page centre, left = centre x from the left edge) --- */
const COLS = [-372, -124, 124, 372];
const T = {
  "Logo":              { tag: "a", text: "DemoShop", left: 86, y: 33, w: 100, h: 24 },
  "Search box":        { tag: "input", text: "", left: 373, y: 33, w: 400, h: 34 },
  "Nav: Deals":        { tag: "a", text: "Deals", left: 640, y: 33, w: 32, h: 18 },
  "Nav: Orders":       { tag: "a", text: "Orders", left: 698, y: 33, w: 40, h: 18 },
  "Nav: Cart":         { tag: "a", text: "Cart", left: 752, y: 33, w: 24, h: 18 },
  "Hero: Shop deals":  { tag: "a", text: "Shop deals", dx: -381, y: 263, w: 110, h: 40 },
  "Category: Shoes":   { tag: "a", text: "Shoes", dx: COLS[0], y: 467, w: 180, h: 60 },
  "Category: Bags":    { tag: "a", text: "Bags", dx: COLS[1], y: 467, w: 180, h: 60 },
  "Category: Watches": { tag: "a", text: "Watches", dx: COLS[2], y: 467, w: 180, h: 60 },
  "Category: Sale":    { tag: "a", text: "Sale", dx: COLS[3], y: 467, w: 180, h: 60 },
  "Recently viewed":   { tag: "div", text: "Canvas Sneaker", dx: 0, y: 706, w: 900, h: 190 },
  "Newsletter: Subscribe": { tag: "button", text: "Subscribe", dx: -438, y: 1759, w: 70, h: 28 },
};
const PRODUCTS = ["Hoodie", "Denim Jacket", "Backpack", "Sunglasses", "Wallet", "Cap", "Belt", "Scarf"];
PRODUCTS.forEach((p, i) => {
  T[`Add to cart: ${p}`] = { tag: "button", text: "Add to cart", dx: COLS[i % 4] - 51, y: i < 4 ? 1097 : 1307, w: 90, h: 28, item: p };
});
// products people tend to like (weights make the heatmap interesting)
const PRODUCT_WEIGHTS = [["Hoodie", 5], ["Denim Jacket", 3], ["Backpack", 2], ["Sunglasses", 2], ["Wallet", 1], ["Cap", 4], ["Belt", 1], ["Scarf", 1]];

const PAGE_H = 1926;
const CATS = [["Category: Shoes", 40], ["Category: Bags", 25], ["Category: Watches", 20], ["Category: Sale", 15]];

/* --- building one session --- */
function makeSession(n, startMs) {
  const sid = `seed-${n.toString(36)}-${Math.floor(rnd() * 1e6).toString(36)}`;
  const pw = rnd() < 0.78 ? 1440 : 1536;
  const vh = 800;
  const events = [];
  let t = startMs;
  let path = "/demo";
  const base = () => ({ site_id: "demo", session_id: sid, page_url: path, page_origin: process.env.SEED_ORIGIN || "http://localhost:5000", page_title: "Demo Shop — ClickStream sandbox" });
  const step = (lo = 1, hi = 9) => { t += (lo + rnd() * (hi - lo)) * 1000; return new Date(t); };

  const view = (ref) => { events.push({ ...base(), event_type: "page_view", timestamp: step(0.2, 1), referrer: ref }); };
  const scroll = (depths) => depths.forEach((d) => events.push({ ...base(), event_type: "scroll", scroll_depth: d, timestamp: step(1, 5) }));
  const custom = (name, props) => events.push({ ...base(), event_type: "custom", name, props, timestamp: step(0.1, 0.6) });
  const click = (label) => {
    const el = T[label];
    const cx = (el.dx !== undefined ? pw / 2 + el.dx : el.left) + jit(el.w * 0.6); // left = measured centre x
    events.push({
      ...base(), event_type: "click", timestamp: step(),
      x: Math.round(cx), y: Math.round(el.y + jit(el.h * 0.6)), vw: pw, vh, pw, ph: PAGE_H,
      selector: `${el.tag}`, el_tag: el.tag, el_text: el.text || undefined, label,
    });
  };
  const goto = (p) => { path = p; view(); };
  const addToCart = () => { const item = weighted(PRODUCT_WEIGHTS); click(`Add to cart: ${item}`); custom("add_to_cart", { item }); };

  view(weighted([[undefined, 55], ["https://www.google.com/", 30], ["https://twitter.com/", 15]]));
  const persona = weighted([["searcher", 28], ["category", 24], ["deals", 14], ["recent", 10], ["scroller", 12], ["bouncer", 12]]);

  if (persona === "searcher") {
    click("Search box"); custom("search", { length: 3 + Math.floor(rnd() * 8) });
    if (rnd() < 0.7) { scroll([25, 50]); if (rnd() < 0.55) addToCart(); }
    if (rnd() < 0.4) { click("Nav: Cart"); goto("/demo/cart"); }
  } else if (persona === "category") {
    const c = weighted(CATS); click(c); goto("/demo/" + c.split(": ")[1].toLowerCase());
    scroll([25, 50, 75].slice(0, 1 + Math.floor(rnd() * 3)));
    if (rnd() < 0.45) addToCart();
    if (rnd() < 0.25) { click("Nav: Cart"); goto("/demo/cart"); }
  } else if (persona === "deals") {
    click("Hero: Shop deals"); goto("/demo/deals"); scroll([25, 50]);
    if (rnd() < 0.5) addToCart();
  } else if (persona === "recent") {
    click("Recently viewed"); scroll([25]);
    if (rnd() < 0.4) addToCart();
    if (rnd() < 0.3) { click("Nav: Orders"); goto("/demo/orders"); }
  } else if (persona === "scroller") {
    scroll([25, 50, 75, 100]);
    if (rnd() < 0.6) addToCart();
    if (rnd() < 0.2) click("Newsletter: Subscribe");
  } else {
    const r = rnd();
    if (r < 0.5) scroll([25]); else if (r < 0.75) click("Logo");
  }
  return events;
}

// busiest in the evening, quieter on early mornings, slightly more on weekends
function randomStart(daysBack) {
  const day = new Date(Date.now() - Math.floor(rnd() * daysBack) * 86400000);
  const hour = weighted([[8, 4], [9, 6], [10, 7], [11, 8], [12, 11], [13, 9], [14, 7], [15, 6], [16, 7], [17, 9], [18, 12], [19, 14], [20, 14], [21, 11], [22, 7], [23, 3], [1, 1], [3, 1]]);
  day.setHours(hour, Math.floor(rnd() * 60), Math.floor(rnd() * 60), 0);
  return Math.min(day.getTime(), Date.now() - 60000);
}

(async () => {
  await mongoose.connect(uri);
  if (flag("reset")) {
    const r = await Event.deleteMany({ session_id: /^seed-/ });
    console.log(`Removed ${r.deletedCount} previously seeded events.`);
  }
  const count = parseInt(opt("count", "400"), 10);
  const all = [];
  for (let i = 0; i < count; i++) all.push(...makeSession(i, randomStart(14)));
  await Event.insertMany(all, { ordered: false });
  console.log(`Seeded ${count} sessions / ${all.length} events into "${mongoose.connection.name}".`);
  await mongoose.disconnect();
})().catch((e) => { console.error(e.message); process.exit(1); });
