import { useEffect, useState } from "react";

// Dev -> local backend. Production build -> deployed API. Override with VITE_API_URL.
export const API =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? "http://localhost:5000" : "https://clickstream-analytics.onrender.com");

// Fetch JSON and keep it fresh. `url` null = skip. `every` (ms) = auto-refresh for live data.
export function useApi(url, every) {
  const [res, setRes] = useState({ url: null, data: null, error: null });

  useEffect(() => {
    if (!url) return;
    let alive = true;
    const load = () => {
      fetch(API + url)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
        .then((data) => alive && setRes({ url, data, error: null }))
        .catch((error) => alive && setRes((prev) => ({ url, data: prev.url === url ? prev.data : null, error })));
    };
    load();
    const id = every ? setInterval(load, every) : null;
    return () => { alive = false; if (id) clearInterval(id); };
  }, [url, every]);

  const fresh = res.url === url;
  return {
    data: url && fresh ? res.data : null,
    error: url && fresh ? res.error : null,
    loading: !!url && !(fresh && (res.data || res.error)),
  };
}
