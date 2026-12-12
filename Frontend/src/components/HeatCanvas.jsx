import { useEffect, useRef } from "react";

// Builds a palette (transparent -> blue -> green -> yellow -> red) once.
const PALETTE = (() => {
  const c = document.createElement("canvas");
  c.width = 1; c.height = 256;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 256);
  [[0, "rgba(59,130,246,0)"], [0.25, "rgba(59,130,246,0.8)"], [0.5, "rgba(34,197,94,0.9)"],
   [0.75, "rgba(250,204,21,0.95)"], [1, "rgba(239,68,68,1)"]].forEach(([o, col]) => grad.addColorStop(o, col));
  g.fillStyle = grad; g.fillRect(0, 0, 1, 256);
  return g.getImageData(0, 0, 1, 256).data;
})();

// points: [{x, y}] in canvas pixels. Draws a real density heatmap (overlapping clicks get hotter).
export default function HeatCanvas({ width, height, points, radius = 28 }) {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || !width || !height) return;
    canvas.width = Math.round(width);
    canvas.height = Math.round(height);
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // 1) accumulate intensity in the alpha channel
    for (const p of points) {
      const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, radius);
      g.addColorStop(0, "rgba(0,0,0,0.35)");
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
    }
    // 2) recolour alpha -> palette
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = d[i + 3];
      if (!a) continue;
      const k = a * 4;
      d[i] = PALETTE[k]; d[i + 1] = PALETTE[k + 1]; d[i + 2] = PALETTE[k + 2]; d[i + 3] = Math.min(PALETTE[k + 3], a * 1.6);
    }
    ctx.putImageData(img, 0, 0);
  }, [width, height, points, radius]);

  return <canvas ref={ref} className="heat-canvas" style={{ width, height }} />;
}
