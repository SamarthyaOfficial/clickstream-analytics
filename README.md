# ClickStream Analytics

A full-stack user analytics application that tracks user interactions (page views and clicks) on a webpage and visualizes them in a dashboard, including per-session user journeys and a click heatmap.

## Screenshots

![App Dashboard](image.png)
![Session Journey](image-1.png)
![Sessions List](image-2.png)
![Heatmap](image-3.png)

## Live Demo

- **Dashboard (frontend):** <https://clickstream-analytics-pi.vercel.app/>
- **API (backend):** <https://clickstream-analytics.onrender.com>
- **Demo shop (for generating tracked events):** `<API>/demo`, served by the backend, no setup needed


## Tech Stack

- **Frontend:** React (Vite), Recharts for the journey chart
- **Backend:** Node.js, Express
- **Database:** MongoDB
- **ODM:** Mongoose
- **Tracking script:** Vanilla JavaScript
- **Hosting:** Vercel (frontend), Render (backend), MongoDB Atlas (database)

## Architecture

```
Tracking script (browser)  ──POST events──►  Express API  ──►  MongoDB
                                                  ▲
React dashboard  ──GET sessions / events / clicks─┘
```

Events are the single unit of data. Every user action (a page view or a click) is stored as one document in an events collection, tagged with a "session_id" that groups all actions from one visit. Sessions are not stored separately, they are derived using a MongoDB aggregation that groups events by "session_id".

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/events` | Store one event, an array, or `{ events: [...] }` (the tracker batches) |
| GET | `/api/sites` | Sites that have sent data |
| GET | `/api/stats?site_id=&days=` | Totals, activity over time, top elements, first actions, scroll depth |
| GET | `/api/pages?site_id=` | Pages with click counts |
| GET | `/tracker.js`, `/demo` | The tracker script and the built-in demo shop |
| GET | `/api/sessions?site_id=` | Sessions with event, click, page and duration summaries |
| GET | `/api/sessions/:id/events` | Get all events for one session, ordered by time (the user journey) |
| GET | `/api/clicks?page_url=<url>` | Get all click events for a page (used by the heatmap) |

## Event Data-Model

```js
{
  site_id, session_id,              // which site, and which visit
  event_type,                       // "page_view" | "click" | "scroll" | "custom"
  page_url, page_origin, page_title, referrer, timestamp,
  x, y, vw, vh, pw, ph,             // clicks: PAGE coordinates + viewport and document size
  selector, el_tag, el_text, label, // what was clicked
  scroll_depth,                     // 25 | 50 | 75 | 100
  name, props                       // custom events
}
```

## Features

- **Event tracking:** a vanilla-JS script captures page views and clicks (with x/y coordinates), assigns a persistent "session_id" via "localStorage", and sends events to the API.
- **Sessions view:** lists every session with its event count, selecting a session shows its ordered event journey.
- **Heatmap view:** a density heatmap drawn over the live page, plus a ranked list of what was clicked.
- **Overview:** date-range picker, live indicator, activity chart, first-action, engagement and scroll-depth breakdowns, light and dark themes.

## Local Setup

### Prerequisites
- Node.js 20+
- Docker Desktop (for a local MongoDB). Or skip Docker and use a MongoDB Atlas connection string.

### Run it
```bash
git clone https://github.com/SamarthyaOfficial/clickstream-analytics.git
cd clickstream-analytics
npm run setup          # installs root, Backend and Frontend dependencies
npm run db             # starts MongoDB in Docker (docker compose up -d)
cp Backend/.env.example Backend/.env     # local Mongo URI is pre-filled
npm run dev            # API on :5000 and dashboard on :5173
```
Open <http://localhost:5173>. The **Get started** page walks you through adding tracking to a site.

### Generate test data with zero setup
The backend serves its own demo shop with the tracker already installed: open <http://localhost:5000/demo>, click and scroll around, then watch the dashboard fill in live. No files to host, no paths to edit, the same on every machine.

### Fill the dashboard with realistic demo traffic
```bash
npm run seed                       # ~400 sessions over the last 14 days (six visitor types)
npm run seed -- --reset --count=800
```
The seed only writes to a **local** database (it refuses an Atlas URI unless you pass `--force`), and everything it creates is prefixed `seed-` so `--reset` removes exactly that.

### Track your own site
```html
<script src="http://localhost:5000/tracker.js" data-site="my-site" async></script>
```
- `data-site` keeps different sites' data apart (shown in the dashboard's site picker).
- `data-track="Add to cart"` on an element gives it a readable name in reports.
- `clickstream.track("add_to_cart", { item: "Cap" })` records a custom event.
- `data-cs-ignore` excludes an element from click tracking. Input values are never read.

## Assumptions & Trade-offs

- **Sessions are derived, not stored.** Rather than maintaining a separate sessions collection, sessions are computed from events via aggregation. This keeps a single source of truth and avoids data getting out of sync, at the cost of running an aggregation on each sessions request.
- **Heatmap coordinates.** Clicks are stored as page coordinates together with the document and viewport size, then scaled to the preview width. The page is shown behind the heat through an iframe, so sites that forbid framing fall back to a plain grid. Visitors with very different layouts (mobile vs desktop) are scaled by width only.
- **Open CORS.** The API currently accepts requests from any origin for ease of deployment and testing. In production this would be restricted to the known frontend domain.
- **Open database network access.** MongoDB Atlas is set to allow connections from any IP (`0.0.0.0/0`) so the deployed backend and local development both connect easily. This should be restricted in production to known server IPs.
- **No authentication.** The assignment scope is tracking and visualization; there is no auth on the API. A production analytics service would add API keys / auth and rate limiting on the events endpoint.
- **Free-tier cold starts.** The backend sleeps on Render's free tier, so the first request after inactivity takes time to load.

## Possible Future Improvements

- Store viewport size per event for accurate heatmaps
- Add a true density-based heatmap (gradient intensity, not just dots)
- Authentication and per-site API keys
