/*
 * ClickStream tracker — add to any page you own:
 *
 *   <script src="https://YOUR-API/tracker.js" data-site="my-site" async></script>
 *
 * Captures page views (including single-page-app route changes), clicks (with page coordinates and
 * a readable element label), scroll depth, and custom events via window.clickstream.track(name, props).
 * Add data-track="Name" to an element to give it a friendly label; add data-cs-ignore to exclude it.
 * It never reads input values or text typed by the visitor.
 */
(function () {
  "use strict";

  // Dashboard previews load pages with ?cs_preview=1 — don't record the person looking at the heatmap.
  if (/[?&]cs_preview=1/.test(location.search) || window.name === "cs-preview") return;

  var script = document.currentScript;
  var SITE = (script && script.getAttribute("data-site")) || "demo";
  var API = (script && script.getAttribute("data-api")) || (script && script.src ? new URL(script.src).origin : "");
  if (!API) return;

  /* ---------- session: new after 30 minutes of inactivity ---------- */
  var SESSION_TTL = 30 * 60 * 1000;
  function getSession() {
    var now = Date.now(), id, last;
    try {
      id = localStorage.getItem("cs_sid");
      last = parseInt(localStorage.getItem("cs_last"), 10) || 0;
      if (!id || now - last > SESSION_TTL) {
        id = "sess-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8);
        localStorage.setItem("cs_sid", id);
      }
      localStorage.setItem("cs_last", String(now));
    } catch (e) {
      id = window.__cs_sid = window.__cs_sid || "sess-" + now.toString(36) + "-" + Math.random().toString(36).slice(2, 8);
    }
    return id;
  }

  /* ---------- batching: send every 2s and when the tab is hidden ---------- */
  var queue = [];
  var timer = null;
  function flush() {
    if (!queue.length) return;
    var batch = queue.splice(0, 50);
    try {
      // text/plain keeps this a "simple" CORS request (no preflight); keepalive survives page unload.
      fetch(API + "/api/events", {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      }).catch(function () {});
    } catch (e) {}
    if (queue.length) flush();
  }
  function send(evt) {
    evt.site_id = SITE;
    evt.session_id = getSession();
    evt.page_url = location.pathname;
    evt.page_origin = location.origin;
    evt.page_title = document.title;
    evt.timestamp = new Date().toISOString();
    queue.push(evt);
    if (!timer) timer = setTimeout(function () { timer = null; flush(); }, 2000);
  }
  document.addEventListener("visibilitychange", function () { if (document.visibilityState === "hidden") flush(); });
  window.addEventListener("pagehide", flush);

  /* ---------- element description ---------- */
  function clean(s) { return (s || "").replace(/\s+/g, " ").trim(); }

  function selectorFor(el) {
    var parts = [];
    for (var i = 0; el && el.nodeType === 1 && el !== document.body && i < 4; i++, el = el.parentElement) {
      var p = el.tagName.toLowerCase();
      if (el.id) { parts.unshift(p + "#" + el.id); break; }
      var cls = (typeof el.className === "string" ? el.className : "").split(/\s+/).filter(Boolean).slice(0, 2);
      if (cls.length) p += "." + cls.join(".");
      parts.unshift(p);
    }
    return parts.join(" > ");
  }

  function describe(target) {
    var el = target.closest ? target.closest("[data-track],a,button,input,select,textarea,summary,label,[role=button]") || target : target;
    var tracked = el.closest && el.closest("[data-track]");
    var isField = /^(input|textarea|select)$/i.test(el.tagName);
    var text = isField ? "" : clean(el.getAttribute("aria-label") || el.innerText || el.textContent).slice(0, 60);
    var fieldName = isField ? clean(el.getAttribute("aria-label") || el.getAttribute("placeholder") || el.name || el.type) : "";
    var tag = el.tagName.toLowerCase();
    return {
      selector: selectorFor(el),
      el_tag: tag,
      el_text: text || undefined,
      label: tracked ? tracked.getAttribute("data-track") : (text.length > 40 ? text.slice(0, 40) + "…" : text) || fieldName || tag,
    };
  }

  /* ---------- page views (also on SPA route changes) ---------- */
  var maxDepth, sentDepth;
  function pageView() {
    maxDepth = 0; sentDepth = {};
    send({ event_type: "page_view", referrer: document.referrer || undefined });
    checkScroll();
  }
  var lastPath = null;
  function maybePageView() {
    if (location.pathname !== lastPath) { lastPath = location.pathname; pageView(); }
  }
  ["pushState", "replaceState"].forEach(function (fn) {
    var orig = history[fn];
    history[fn] = function () { var r = orig.apply(this, arguments); setTimeout(maybePageView, 0); return r; };
  });
  window.addEventListener("popstate", maybePageView);

  /* ---------- clicks ---------- */
  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest || t.closest("[data-cs-ignore]")) return;
    var d = describe(t), de = document.documentElement;
    send({
      event_type: "click",
      x: Math.round(e.pageX), y: Math.round(e.pageY),
      vw: window.innerWidth, vh: window.innerHeight,
      pw: de.scrollWidth, ph: de.scrollHeight,
      selector: d.selector, el_tag: d.el_tag, el_text: d.el_text, label: d.label,
    });
  }, true);

  /* ---------- scroll depth: reported once at 25/50/75/100% per page view ---------- */
  function checkScroll() {
    var de = document.documentElement;
    var scrollable = Math.max(de.scrollHeight - window.innerHeight, 1);
    var pct = Math.min(100, Math.round(((window.scrollY + window.innerHeight) / de.scrollHeight) * 100));
    if (scrollable <= 1) pct = 100;
    [25, 50, 75, 100].forEach(function (m) {
      if (pct >= m && !sentDepth[m]) {
        sentDepth[m] = true;
        send({ event_type: "scroll", scroll_depth: m });
      }
    });
  }
  var scrollTimer;
  window.addEventListener("scroll", function () {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(checkScroll, 150);
  }, { passive: true });

  /* ---------- public API ---------- */
  window.clickstream = {
    track: function (name, props) {
      if (typeof name !== "string" || !name) return;
      send({ event_type: "custom", name: name.slice(0, 60), props: props && typeof props === "object" ? props : undefined });
    },
    site: SITE,
  };

  maybePageView();
})();
