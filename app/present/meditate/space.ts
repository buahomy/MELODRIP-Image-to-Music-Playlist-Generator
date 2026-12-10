// The meditation backdrop: a deep-space field of glittering stars that drift
// slowly, soft nebula light, and a simplified line drawing of the Nancy Grace
// Roman Space Telescope floating by (tube, tilted sunshade, gold bus, solar
// wings). Plain 2D canvas, light enough for a phone.

type Star = { x: number; y: number; z: number; r: number; tw: number; sp: number; glint: number };

export function startSpace(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, dpr = 1, frame = 0;
  let stars: Star[] = [];

  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const n = Math.round((w * h) / 2600);
    stars = Array.from({ length: n }, () => ({
      x: Math.random() * w, y: Math.random() * h, z: 0.2 + Math.random() * 0.8,
      r: Math.random() * 1.3 + 0.3, tw: Math.random() * Math.PI * 2, sp: 0.5 + Math.random() * 2.5,
      glint: Math.random() < 0.06 ? 1 : 0, // a few bigger stars flare like glitter
    }));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();

  const telescope = (t: number) => {
    // drifts slowly across the upper sky and back, turning a little
    // drifts gently in the upper right, away from the headline
    const phone = w < 700;
    const cx = w * (phone ? 0.82 : 0.86) + (reduced ? 0 : w * 0.03 * Math.sin(t * 0.00006));
    const cy = h * (phone ? 0.07 : 0.16) + (reduced ? 0 : h * 0.015 * Math.sin(t * 0.00009));
    const s = phone ? 0.42 : Math.min(w, h) * 0.0011 + 0.2;
    ctx.globalAlpha = phone ? 0.7 : 0.9;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.45 + (reduced ? 0 : 0.08 * Math.sin(t * 0.00012)));
    ctx.scale(s, s);
    ctx.lineWidth = 1.6 / s;
    ctx.shadowColor = "rgba(170, 190, 255, 0.8)";
    ctx.shadowBlur = 12;
    ctx.strokeStyle = "rgba(220, 228, 255, 0.85)";
    ctx.fillStyle = "rgba(60, 70, 120, 0.35)";
    // outer barrel
    ctx.beginPath(); ctx.roundRect(-34, -90, 68, 120, 6); ctx.fill(); ctx.stroke();
    // tilted sunshade / aperture cover
    ctx.beginPath(); ctx.moveTo(-34, -90); ctx.lineTo(-30, -128); ctx.lineTo(40, -104); ctx.lineTo(34, -90); ctx.closePath(); ctx.fill(); ctx.stroke();
    // barrel rings
    for (const y of [-60, -30, 0]) { ctx.beginPath(); ctx.moveTo(-34, y); ctx.lineTo(34, y); ctx.stroke(); }
    // gold instrument bus
    ctx.fillStyle = "rgba(255, 205, 120, 0.55)";
    ctx.strokeStyle = "rgba(255, 220, 150, 0.95)";
    ctx.beginPath(); ctx.moveTo(-44, 30); ctx.lineTo(44, 30); ctx.lineTo(36, 58); ctx.lineTo(-36, 58); ctx.closePath(); ctx.fill(); ctx.stroke();
    // solar wings
    ctx.fillStyle = "rgba(90, 120, 255, 0.45)";
    ctx.strokeStyle = "rgba(170, 190, 255, 0.9)";
    for (const sgn of [-1, 1]) {
      ctx.beginPath(); ctx.rect(sgn > 0 ? 44 : -124, 34, 80, 20); ctx.fill(); ctx.stroke();
      for (let k = 1; k < 4; k++) { const x = (sgn > 0 ? 44 : -124) + k * 20; ctx.beginPath(); ctx.moveTo(x, 34); ctx.lineTo(x, 54); ctx.stroke(); }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  };

  const draw = (t: number) => {
    frame = requestAnimationFrame(draw);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, 0, h);
    bg.addColorStop(0, "#05041a");
    bg.addColorStop(1, "#0d0830");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    // nebula glow
    for (const [x, y, r, c] of [[0.8, 0.25, 0.55, "rgba(150, 80, 255, 0.16)"], [0.15, 0.85, 0.6, "rgba(255, 110, 200, 0.12)"], [0.55, 0.6, 0.4, "rgba(80, 140, 255, 0.10)"]] as const) {
      const g = ctx.createRadialGradient(w * x, h * y, 0, w * x, h * y, Math.max(w, h) * r);
      g.addColorStop(0, c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    // stars drift sideways at their own depth and twinkle
    for (const st of stars) {
      if (!reduced) {
        st.x -= st.z * 0.06;
        if (st.x < -2) st.x = w + 2;
      }
      const a = 0.35 + 0.65 * Math.abs(Math.sin(st.tw + t * 0.001 * st.sp));
      ctx.globalAlpha = a * (0.4 + st.z * 0.6);
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r * st.z, 0, Math.PI * 2);
      ctx.fill();
      if (st.glint && a > 0.8) {
        // a four-point glitter flare
        const L = 6 + 8 * (a - 0.8) * 5;
        ctx.strokeStyle = "rgba(255, 240, 255, 0.8)";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(st.x - L, st.y); ctx.lineTo(st.x + L, st.y);
        ctx.moveTo(st.x, st.y - L); ctx.lineTo(st.x, st.y + L);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    telescope(t);
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    ro.disconnect();
  };
}
