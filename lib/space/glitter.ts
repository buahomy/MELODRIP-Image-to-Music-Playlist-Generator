// A glittering galaxy backdrop shared by Space Lab and Wave Wheel: pink and
// violet nebula light, drifting stars that twinkle, and a few that flare like
// glitter. Plain 2D canvas, light enough for a phone.

export function startGlitter(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let w = 0, h = 0, dpr = 1, frame = 0;
  let stars: { x: number; y: number; z: number; r: number; tw: number; sp: number; glint: boolean; hue: number }[] = [];
  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    stars = Array.from({ length: Math.round((w * h) / 2200) }, () => ({
      x: Math.random() * w, y: Math.random() * h, z: 0.2 + Math.random() * 0.8, r: Math.random() * 1.4 + 0.3,
      tw: Math.random() * 6.28, sp: 0.5 + Math.random() * 2.5, glint: Math.random() < 0.07, hue: [300, 280, 200, 330][Math.floor(Math.random() * 4)],
    }));
  };
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  resize();
  const draw = (t: number) => {
    frame = requestAnimationFrame(draw);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, "#0b0626");
    bg.addColorStop(0.5, "#160a3e");
    bg.addColorStop(1, "#1f0838");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    const drift = reduced ? 0 : t * 0.00003;
    for (const [x, y, r, c] of [
      [0.8 + 0.05 * Math.sin(drift * 3), 0.2, 0.6, "rgba(255, 110, 200, 0.22)"],
      [0.15, 0.75 + 0.05 * Math.cos(drift * 2), 0.65, "rgba(150, 90, 255, 0.24)"],
      [0.55, 0.5, 0.45, "rgba(110, 160, 255, 0.10)"],
    ] as const) {
      const g = ctx.createRadialGradient(w * x, h * y, 0, w * x, h * y, Math.max(w, h) * r);
      g.addColorStop(0, c);
      g.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    }
    for (const s of stars) {
      if (!reduced) {
        s.y -= s.z * 0.05;
        if (s.y < -2) s.y = h + 2;
      }
      const a = 0.3 + 0.7 * Math.abs(Math.sin(s.tw + t * 0.001 * s.sp));
      ctx.globalAlpha = a * (0.4 + 0.6 * s.z);
      ctx.fillStyle = `hsl(${s.hue} 100% 92%)`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r * s.z, 0, 6.283);
      ctx.fill();
      if (s.glint && a > 0.82) {
        const L = 5 + (a - 0.82) * 60;
        ctx.strokeStyle = `hsla(${s.hue} 100% 85% / 0.85)`;
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(s.x - L, s.y); ctx.lineTo(s.x + L, s.y);
        ctx.moveTo(s.x, s.y - L); ctx.lineTo(s.x, s.y + L);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
  };
  frame = requestAnimationFrame(draw);
  return () => {
    cancelAnimationFrame(frame);
    ro.disconnect();
  };
}
