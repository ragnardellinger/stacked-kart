// Painterly canvas art for STACKED!: karts, the wobbling crate tower, items,
// roadside props and layered skies. Everything is drawn from primitives with
// gradients, speckle texture and rim light so frames read as illustration,
// not flat shapes. No image assets: the game is fully offline.

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function speckle(ctx, x, y, w, h, n, color, seed) {
  ctx.fillStyle = color;
  let s = seed * 7919 + 13;
  for (let i = 0; i < n; i++) {
    s = (s * 16807) % 2147483647;
    const px = x + (s % 1000) / 1000 * w;
    s = (s * 16807) % 2147483647;
    const py = y + (s % 1000) / 1000 * h;
    ctx.fillRect(px, py, Math.max(1, w * 0.008), Math.max(1, h * 0.02));
  }
}

// One wooden crate with a lit top face, planked front, corner braces and a
// stencilled mark. (cx, cy) is the centre of the front face.
export function drawCrate(ctx, cx, cy, w, tilt, glow) {
  const h = w * 0.72;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  if (glow) {
    const g = ctx.createRadialGradient(0, 0, w * 0.1, 0, 0, w * 0.95);
    g.addColorStop(0, 'rgba(255,205,80,0.75)');
    g.addColorStop(1, 'rgba(255,205,80,0)');
    ctx.fillStyle = g;
    ctx.fillRect(-w, -w, w * 2, w * 2);
  }
  // top face
  ctx.fillStyle = '#f7c65c';
  ctx.beginPath();
  ctx.moveTo(-w / 2, -h / 2);
  ctx.lineTo(-w / 2 + w * 0.16, -h / 2 - w * 0.17);
  ctx.lineTo(w / 2 + w * 0.16, -h / 2 - w * 0.17);
  ctx.lineTo(w / 2, -h / 2);
  ctx.closePath(); ctx.fill();
  // side face
  ctx.fillStyle = '#a86a1e';
  ctx.beginPath();
  ctx.moveTo(w / 2, -h / 2);
  ctx.lineTo(w / 2 + w * 0.16, -h / 2 - w * 0.17);
  ctx.lineTo(w / 2 + w * 0.16, h / 2 - w * 0.17);
  ctx.lineTo(w / 2, h / 2);
  ctx.closePath(); ctx.fill();
  // front face with plank gradient
  const fg = ctx.createLinearGradient(0, -h / 2, 0, h / 2);
  fg.addColorStop(0, '#eaa93c'); fg.addColorStop(0.55, '#d98f26'); fg.addColorStop(1, '#b96f18');
  ctx.fillStyle = fg;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeStyle = 'rgba(90,50,10,0.55)';
  ctx.lineWidth = Math.max(1, w * 0.022);
  for (let i = 1; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-w / 2, -h / 2 + h * i / 3);
    ctx.lineTo(w / 2, -h / 2 + h * i / 3);
    ctx.stroke();
  }
  // dark outline so stacked crates read as separate boxes
  ctx.strokeStyle = 'rgba(70,38,8,0.9)';
  ctx.lineWidth = Math.max(1.5, w * 0.03);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
  // corner braces
  ctx.strokeStyle = '#7c4a12';
  ctx.lineWidth = Math.max(1.5, w * 0.055);
  ctx.strokeRect(-w / 2 + w * 0.03, -h / 2 + w * 0.03, w - w * 0.06, h - w * 0.06);
  ctx.beginPath();
  ctx.moveTo(-w / 2, h / 2); ctx.lineTo(w / 2, -h / 2);
  ctx.strokeStyle = 'rgba(124,74,18,0.5)';
  ctx.stroke();
  // stencil star
  ctx.fillStyle = 'rgba(255,244,214,0.9)';
  ctx.beginPath();
  const R = w * 0.13, r2 = R * 0.45;
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const rad = i % 2 ? r2 : R;
    const px = Math.cos(a) * rad, py = Math.sin(a) * rad;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath(); ctx.fill();
  speckle(ctx, -w / 2, -h / 2, w, h, 14, 'rgba(90,50,10,0.25)', Math.floor(w * 10));
  ctx.restore();
}

// The tower: crates stacked on a rack behind the seat, each one tilting a
// little more than the one below, so the whole pile visibly leans and sways.
export function drawTower(ctx, baseX, baseY, crateW, count, wobble, time) {
  if (count <= 0) return;
  // Squat perspective: each higher crate sits a little closer than the last,
  // so a full 12-crate tower stays in frame while still looming.
  const step = crateW * 0.52;
  for (let i = 0; i < count; i++) {
    const lean = wobble * (i + 1) * 0.16;
    const sway = Math.sin(time * 3.1 + i * 0.55) * crateW * 0.012 * (i + 1) * (0.4 + Math.abs(wobble));
    const shrink = 1 - i * 0.016;
    const rise = step * (i - i * i * 0.034);
    const jitter = (i % 2 ? 1 : -1) * crateW * 0.022;
    drawCrate(ctx, baseX + lean * crateW * 1.15 + sway + jitter, baseY - rise,
      crateW * shrink, lean * 0.55 + Math.sin(time * 2.3 + i) * 0.008, false);
  }
}

function drawTire(ctx, x, y, w, h, spin) {
  const g = ctx.createLinearGradient(x, y - h / 2, x, y + h / 2);
  g.addColorStop(0, '#3a3a44'); g.addColorStop(0.5, '#17171e'); g.addColorStop(1, '#26262f');
  ctx.fillStyle = g;
  rr(ctx, x - w / 2, y - h / 2, w, h, w * 0.32); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = Math.max(1, w * 0.05);
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x - w * 0.34, y + i * h * 0.17 + (spin % (h * 0.17)));
    ctx.lineTo(x + w * 0.34, y + i * h * 0.17 + (spin % (h * 0.17)) - h * 0.05);
    ctx.stroke();
  }
  ctx.fillStyle = '#c9ccd6';
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.20, h * 0.20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5a5e6e';
  ctx.beginPath(); ctx.ellipse(x, y, w * 0.09, h * 0.09, 0, 0, Math.PI * 2); ctx.fill();
}

// A kart seen from rear three-quarter: fat rear tires, wing, engine, driver
// with helmet and arms on the wheel, exhausts, and the crate tower.
// (cx, baseY) is the ground contact centre; w is the kart's full width.
export function drawKart(ctx, cx, baseY, w, colors, opts = {}) {
  const tower = opts.tower || 0;
  const wobble = opts.wobble || 0;
  const steer = opts.steer || 0;
  const bounce = opts.bounce || 0;
  const time = opts.time || 0;
  const squash = opts.squash || 1;
  const y = baseY + bounce;
  ctx.save();
  ctx.translate(cx, y);
  ctx.rotate((opts.lean || 0) + steer * 0.05);
  ctx.scale(1, squash);
  // ground shadow
  ctx.fillStyle = 'rgba(10,6,20,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, -w * 0.015, w * 0.56, w * 0.075, 0, 0, Math.PI * 2);
  ctx.fill();
  // tower rack + crates (behind driver, offset so the pile stays readable)
  if (tower > 0) {
    ctx.strokeStyle = '#2c2c38';
    ctx.lineWidth = Math.max(2, w * 0.022);
    ctx.beginPath();
    ctx.moveTo(w * 0.10, -w * 0.30);
    ctx.lineTo(w * 0.20 + wobble * w * 0.10, -w * 0.30 - tower * w * 0.088);
    ctx.stroke();
    drawTower(ctx, w * 0.185, -w * 0.335, w * 0.29, tower, wobble, time);
  }
  // rear tires
  drawTire(ctx, -w * 0.40, -w * 0.135, w * 0.24, w * 0.27, opts.spin || 0);
  drawTire(ctx, w * 0.40, -w * 0.135, w * 0.24, w * 0.27, opts.spin || 0);
  // front tires peeking out
  drawTire(ctx, -w * 0.335, -w * 0.30, w * 0.15, w * 0.17, opts.spin || 0);
  drawTire(ctx, w * 0.335, -w * 0.30, w * 0.15, w * 0.17, opts.spin || 0);
  // chassis / bodywork with painted gradient and racing stripe
  const bg = ctx.createLinearGradient(0, -w * 0.46, 0, -w * 0.06);
  bg.addColorStop(0, colors.body); bg.addColorStop(0.7, colors.body); bg.addColorStop(1, colors.dark);
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(-w * 0.36, -w * 0.10);
  ctx.quadraticCurveTo(-w * 0.40, -w * 0.34, -w * 0.24, -w * 0.40);
  ctx.lineTo(w * 0.24, -w * 0.40);
  ctx.quadraticCurveTo(w * 0.40, -w * 0.34, w * 0.36, -w * 0.10);
  ctx.quadraticCurveTo(0, -w * 0.015, -w * 0.36, -w * 0.10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.beginPath();
  ctx.moveTo(-w * 0.07, -w * 0.40); ctx.lineTo(w * 0.07, -w * 0.40);
  ctx.lineTo(w * 0.10, -w * 0.06); ctx.lineTo(-w * 0.10, -w * 0.06);
  ctx.closePath(); ctx.fill();
  speckle(ctx, -w * 0.34, -w * 0.38, w * 0.68, w * 0.3, 20, 'rgba(255,255,255,0.10)', 7);
  // side pods
  ctx.fillStyle = colors.dark;
  rr(ctx, -w * 0.44, -w * 0.30, w * 0.17, w * 0.16, w * 0.05); ctx.fill();
  rr(ctx, w * 0.27, -w * 0.30, w * 0.17, w * 0.16, w * 0.05); ctx.fill();
  // rear wing on struts, wide enough to read past the driver's shoulders
  ctx.strokeStyle = '#22222c';
  ctx.lineWidth = Math.max(2, w * 0.03);
  ctx.beginPath();
  ctx.moveTo(-w * 0.18, -w * 0.36); ctx.lineTo(-w * 0.24, -w * 0.50);
  ctx.moveTo(w * 0.18, -w * 0.36); ctx.lineTo(w * 0.24, -w * 0.50);
  ctx.stroke();
  const wg = ctx.createLinearGradient(0, -w * 0.62, 0, -w * 0.54);
  wg.addColorStop(0, '#3a3a4c'); wg.addColorStop(1, '#1c1c28');
  ctx.fillStyle = wg;
  rr(ctx, -w * 0.46, -w * 0.62, w * 0.92, w * 0.075, w * 0.03); ctx.fill();
  ctx.fillStyle = colors.accent;
  ctx.fillRect(-w * 0.46, -w * 0.62, w * 0.92, w * 0.018);
  ctx.fillStyle = colors.body;
  rr(ctx, -w * 0.50, -w * 0.655, w * 0.06, w * 0.14, w * 0.02); ctx.fill();
  rr(ctx, w * 0.44, -w * 0.655, w * 0.06, w * 0.14, w * 0.02); ctx.fill();
  ctx.fillStyle = 'rgba(244,241,255,0.92)';
  ctx.font = `900 ${Math.max(7, w * 0.048)}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('STACKED!', 0, -w * 0.578);
  // engine block + exhausts with flame when boosting
  ctx.fillStyle = '#3a3a46';
  rr(ctx, -w * 0.13, -w * 0.34, w * 0.26, w * 0.17, w * 0.03); ctx.fill();
  ctx.fillStyle = '#191922';
  for (let i = 0; i < 3; i++) ctx.fillRect(-w * 0.10, -w * 0.315 + i * w * 0.045, w * 0.20, w * 0.018);
  for (const sx of [-1, 1]) {
    ctx.fillStyle = '#8b90a2';
    rr(ctx, sx * w * 0.20 - w * 0.035, -w * 0.20, w * 0.07, w * 0.09, w * 0.02); ctx.fill();
    if (opts.flame) {
      const fl = w * (0.16 + 0.07 * Math.sin(time * 40 + sx));
      const fg2 = ctx.createLinearGradient(0, -w * 0.12, 0, -w * 0.12 + fl);
      fg2.addColorStop(0, '#fff3c4'); fg2.addColorStop(0.4, '#ffb347'); fg2.addColorStop(1, 'rgba(226,59,59,0)');
      ctx.fillStyle = fg2;
      ctx.beginPath();
      ctx.moveTo(sx * w * 0.20 - w * 0.045, -w * 0.12);
      ctx.lineTo(sx * w * 0.20 + w * 0.045, -w * 0.12);
      ctx.lineTo(sx * w * 0.20, -w * 0.12 + fl);
      ctx.closePath(); ctx.fill();
    }
  }
  // driver: suit torso, arms to the wheel, helmet with visor and stripe
  const leanX = steer * w * 0.03;
  const suitG = ctx.createLinearGradient(0, -w * 0.68, 0, -w * 0.34);
  suitG.addColorStop(0, colors.suit); suitG.addColorStop(1, colors.dark);
  ctx.fillStyle = suitG;
  ctx.beginPath();
  ctx.moveTo(-w * 0.145 + leanX, -w * 0.34);
  ctx.quadraticCurveTo(-w * 0.175 + leanX, -w * 0.58, -w * 0.115 + leanX, -w * 0.65);
  ctx.quadraticCurveTo(leanX, -w * 0.695, w * 0.115 + leanX, -w * 0.65);
  ctx.quadraticCurveTo(w * 0.175 + leanX, -w * 0.58, w * 0.145 + leanX, -w * 0.34);
  ctx.closePath(); ctx.fill();
  // suit centre stripe + shoulder pads
  ctx.fillStyle = colors.accent;
  ctx.fillRect(leanX - w * 0.028, -w * 0.66, w * 0.056, w * 0.30);
  ctx.fillStyle = colors.body;
  ctx.beginPath(); ctx.ellipse(-w * 0.145 + leanX, -w * 0.615, w * 0.062, w * 0.05, -0.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(w * 0.145 + leanX, -w * 0.615, w * 0.062, w * 0.05, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = colors.suit;
  ctx.lineWidth = w * 0.068;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-w * 0.14 + leanX, -w * 0.60);
  ctx.quadraticCurveTo(-w * 0.23, -w * 0.52, -w * 0.13 + steer * w * 0.02, -w * 0.45);
  ctx.moveTo(w * 0.14 + leanX, -w * 0.60);
  ctx.quadraticCurveTo(w * 0.23, -w * 0.52, w * 0.13 + steer * w * 0.02, -w * 0.45);
  ctx.stroke();
  // steering wheel
  ctx.strokeStyle = '#191922';
  ctx.lineWidth = Math.max(2, w * 0.028);
  ctx.beginPath();
  ctx.ellipse(steer * w * 0.02, -w * 0.445, w * 0.145, w * 0.085, steer * 0.5, 0, Math.PI * 2);
  ctx.stroke();
  // gloves
  ctx.fillStyle = colors.accent;
  for (const sx of [-1, 1]) {
    ctx.beginPath();
    ctx.arc(sx * w * 0.135 + steer * w * 0.02, -w * 0.445, w * 0.042, 0, Math.PI * 2);
    ctx.fill();
  }
  // helmet
  const hx = leanX, hy = -w * 0.765, hr = w * 0.148;
  const hg = ctx.createRadialGradient(hx - hr * 0.45, hy - hr * 0.55, hr * 0.15, hx, hy, hr * 1.2);
  hg.addColorStop(0, '#fff8e6'); hg.addColorStop(0.35, colors.helmet); hg.addColorStop(1, colors.dark);
  ctx.fillStyle = hg;
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.fill();
  // centre stripe over the crown, goggle strap around the back
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, hr, 0, Math.PI * 2); ctx.clip();
  ctx.fillStyle = colors.body;
  ctx.fillRect(hx - hr * 0.30, hy - hr, hr * 0.60, hr * 1.25);
  ctx.fillStyle = 'rgba(16,20,38,0.88)';
  ctx.fillRect(hx - hr, hy - hr * 0.16, hr * 2, hr * 0.30);
  ctx.fillStyle = 'rgba(255,255,255,0.35)';
  ctx.beginPath(); ctx.ellipse(hx - hr * 0.42, hy - hr * 0.52, hr * 0.34, hr * 0.18, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,217,122,0.85)';
  ctx.lineWidth = Math.max(1.5, w * 0.012);
  ctx.beginPath(); ctx.arc(hx, hy, hr * 0.97, -0.5, 0.9); ctx.stroke();
  ctx.restore();
}

// Floating pickup icons, each with its own silhouette and glow ring.
export function drawItem(ctx, cx, cy, w, kind, time) {
  if (!Number.isFinite(cx + cy + w) || w <= 0) return;
  const bob = Math.sin(time * 3.4 + cx * 0.01) * w * 0.08;
  const y = cy + bob;
  ctx.save();
  const g = ctx.createRadialGradient(cx, y, w * 0.1, cx, y, w * 0.85);
  g.addColorStop(0, 'rgba(255,240,200,0.55)');
  g.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = g;
  ctx.fillRect(cx - w, y - w, w * 2, w * 2);
  // ground ring
  ctx.strokeStyle = 'rgba(255,217,122,0.8)';
  ctx.lineWidth = Math.max(1.5, w * 0.045);
  ctx.beginPath();
  ctx.ellipse(cx, cy + w * 0.62, w * 0.52, w * 0.16, 0, 0, Math.PI * 2);
  ctx.stroke();
  if (kind === 'crate') {
    drawCrate(ctx, cx, y, w * 0.95, Math.sin(time * 2.2) * 0.06, true);
  } else if (kind === 'chili') {
    ctx.translate(cx, y); ctx.rotate(-0.5 + Math.sin(time * 3) * 0.1);
    const cg = ctx.createLinearGradient(0, -w * 0.4, 0, w * 0.5);
    cg.addColorStop(0, '#ff6a4d'); cg.addColorStop(1, '#b91f1f');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(-w * 0.1, -w * 0.38);
    ctx.quadraticCurveTo(w * 0.42, -w * 0.1, w * 0.18, w * 0.42);
    ctx.quadraticCurveTo(w * 0.05, w * 0.55, -w * 0.05, w * 0.42);
    ctx.quadraticCurveTo(-w * 0.3, w * 0.05, -w * 0.1, -w * 0.38);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = w * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-w * 0.1, -w * 0.38);
    ctx.quadraticCurveTo(-w * 0.02, -w * 0.58, w * 0.16, -w * 0.6); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.beginPath(); ctx.ellipse(-w * 0.02, -w * 0.05, w * 0.07, w * 0.2, 0.3, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'oil') {
    ctx.translate(cx, y);
    ctx.fillStyle = '#23233a';
    rr(ctx, -w * 0.3, -w * 0.42, w * 0.6, w * 0.84, w * 0.12); ctx.fill();
    ctx.fillStyle = '#3b3f5e';
    rr(ctx, -w * 0.3, -w * 0.42, w * 0.6, w * 0.2, w * 0.1); ctx.fill();
    ctx.fillStyle = '#8b90ff';
    ctx.beginPath();
    ctx.moveTo(0, -w * 0.18);
    ctx.quadraticCurveTo(w * 0.2, w * 0.08, w * 0.14, w * 0.2);
    ctx.quadraticCurveTo(0, w * 0.32, -w * 0.14, w * 0.2);
    ctx.quadraticCurveTo(-w * 0.2, w * 0.08, 0, -w * 0.18);
    ctx.fill();
  } else if (kind === 'spring') {
    ctx.translate(cx, y);
    ctx.strokeStyle = '#37e0d4'; ctx.lineWidth = w * 0.11; ctx.lineCap = 'round';
    ctx.beginPath();
    const coils = 4;
    for (let i = 0; i <= coils * 2; i++) {
      const px = (i % 2 ? 1 : -1) * w * 0.3;
      const py = w * 0.42 - i * (w * 0.84 / (coils * 2));
      if (i === 0) ctx.moveTo(0, py); else ctx.lineTo(px, py);
    }
    ctx.stroke();
    ctx.fillStyle = '#ff4fa3';
    rr(ctx, -w * 0.42, -w * 0.56, w * 0.84, w * 0.16, w * 0.06); ctx.fill();
    rr(ctx, -w * 0.42, w * 0.42, w * 0.84, w * 0.16, w * 0.06); ctx.fill();
  } else if (kind === 'magnet') {
    ctx.translate(cx, y); ctx.rotate(Math.sin(time * 2.6) * 0.14);
    ctx.lineWidth = w * 0.3;
    ctx.strokeStyle = '#e23b3b';
    ctx.beginPath(); ctx.arc(0, -w * 0.05, w * 0.32, Math.PI, 0); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-w * 0.32, -w * 0.05); ctx.lineTo(-w * 0.32, w * 0.34);
    ctx.moveTo(w * 0.32, -w * 0.05); ctx.lineTo(w * 0.32, w * 0.34);
    ctx.stroke();
    ctx.fillStyle = '#e8e3d8';
    ctx.fillRect(-w * 0.47, w * 0.18, w * 0.3, w * 0.2);
    ctx.fillRect(w * 0.17, w * 0.18, w * 0.3, w * 0.2);
  }
  ctx.restore();
}

// Roadside props. (x, baseY) ground point, s = height in pixels.
export function drawProp(ctx, x, baseY, s, kind, time, seed) {
  ctx.save();
  ctx.translate(x, baseY);
  if (kind === 'palm') {
    ctx.strokeStyle = '#5e3d22'; ctx.lineWidth = Math.max(2, s * 0.045); ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(s * 0.10, -s * 0.55, s * 0.22, -s * 0.92);
    ctx.stroke();
    const sway = Math.sin(time * 1.6 + seed) * s * 0.02;
    ctx.strokeStyle = '#2e7d4f'; ctx.lineWidth = Math.max(2, s * 0.035);
    for (let i = 0; i < 7; i++) {
      const a = Math.PI * (0.05 + i * 0.15);
      ctx.beginPath();
      ctx.moveTo(s * 0.22, -s * 0.92);
      ctx.quadraticCurveTo(
        s * 0.22 + Math.cos(a) * s * 0.34 + sway, -s * 0.92 - Math.sin(a) * s * 0.30,
        s * 0.22 + Math.cos(a) * s * 0.52 + sway, -s * 0.92 - Math.sin(a) * s * 0.30 + s * 0.22);
      ctx.stroke();
    }
    ctx.fillStyle = '#8a5a2b';
    ctx.beginPath(); ctx.arc(s * 0.18, -s * 0.88, s * 0.045, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.27, -s * 0.86, s * 0.04, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'lamp') {
    ctx.strokeStyle = '#2c2c38'; ctx.lineWidth = Math.max(2, s * 0.035);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s * 0.95);
    ctx.quadraticCurveTo(0, -s * 1.02, s * 0.22, -s * 1.0); ctx.stroke();
    const g = ctx.createRadialGradient(s * 0.24, -s * 0.98, 1, s * 0.24, -s * 0.98, s * 0.34);
    g.addColorStop(0, 'rgba(255,217,122,0.95)');
    g.addColorStop(1, 'rgba(255,217,122,0)');
    ctx.fillStyle = g;
    ctx.fillRect(s * 0.24 - s * 0.34, -s * 1.32, s * 0.68, s * 0.68);
    ctx.fillStyle = '#ffe9b0';
    ctx.beginPath(); ctx.arc(s * 0.24, -s * 0.98, s * 0.05, 0, Math.PI * 2); ctx.fill();
  } else if (kind === 'container' || kind === 'crate-stack') {
    const cols = ['#c73e3a', '#1f7a8c', '#e08a2e', '#3f6fb5', '#5e8c3f'];
    const c1 = cols[seed % cols.length], c2 = cols[(seed + 2) % cols.length];
    const w = s * 0.95, h = s * 0.42;
    for (const [dy, col] of [[0, c1], [-h, c2]]) {
      ctx.fillStyle = col;
      ctx.fillRect(-w / 2, dy - h, w, h);
      ctx.fillStyle = 'rgba(255,255,255,0.13)';
      ctx.fillRect(-w / 2, dy - h, w, h * 0.16);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = Math.max(1, s * 0.012);
      for (let i = 1; i < 7; i++) {
        ctx.beginPath();
        ctx.moveTo(-w / 2 + w * i / 7, dy - h);
        ctx.lineTo(-w / 2 + w * i / 7, dy);
        ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.5)';
      ctx.strokeRect(-w / 2, dy - h, w, h);
    }
    if (kind === 'crate-stack') drawCrate(ctx, w * 0.1, -h * 2 - s * 0.14, s * 0.4, 0.05, false);
  } else if (kind === 'bunting') {
    ctx.strokeStyle = '#3a2c22'; ctx.lineWidth = Math.max(2, s * 0.03);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -s); ctx.stroke();
    const cols = ['#e23b3b', '#ffd97a', '#37e0d4', '#ff4fa3', '#f59b23'];
    for (let i = 0; i < 5; i++) {
      const t = i / 5;
      const px = s * 0.55 * t, py = -s + Math.sin(t * Math.PI) * s * 0.10 + t * s * 0.06;
      ctx.fillStyle = cols[(i + seed) % cols.length];
      ctx.beginPath();
      ctx.moveTo(px, py); ctx.lineTo(px + s * 0.11, py + s * 0.02);
      ctx.lineTo(px + s * 0.05, py + s * 0.16);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -s);
    ctx.quadraticCurveTo(s * 0.3, -s * 0.88, s * 0.58, -s * 0.92); ctx.stroke();
  } else if (kind === 'cactus') {
    ctx.fillStyle = '#2e7d4f';
    rr(ctx, -s * 0.09, -s * 0.95, s * 0.18, s * 0.95, s * 0.09); ctx.fill();
    rr(ctx, -s * 0.34, -s * 0.72, s * 0.14, s * 0.4, s * 0.07); ctx.fill();
    rr(ctx, -s * 0.34, -s * 0.42, s * 0.26, s * 0.13, s * 0.06); ctx.fill();
    rr(ctx, s * 0.2, -s * 0.82, s * 0.14, s * 0.46, s * 0.07); ctx.fill();
    rr(ctx, s * 0.08, -s * 0.48, s * 0.26, s * 0.13, s * 0.06); ctx.fill();
    ctx.fillStyle = '#ff6fa5';
    ctx.beginPath(); ctx.arc(0, -s * 0.98, s * 0.055, 0, Math.PI * 2); ctx.fill();
    speckle(ctx, -s * 0.08, -s * 0.9, s * 0.16, s * 0.85, 16, 'rgba(255,255,255,0.35)', seed + 3);
  } else if (kind === 'rock') {
    const g = ctx.createLinearGradient(0, -s * 0.7, 0, 0);
    g.addColorStop(0, '#c47a52'); g.addColorStop(1, '#8a4f33');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-s * 0.5, 0); ctx.lineTo(-s * 0.34, -s * 0.52);
    ctx.lineTo(-s * 0.05, -s * 0.7); ctx.lineTo(s * 0.3, -s * 0.48);
    ctx.lineTo(s * 0.52, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(90,45,25,0.6)'; ctx.lineWidth = Math.max(1, s * 0.02);
    for (let i = 1; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-s * 0.45 + i * s * 0.05, -s * 0.16 * i);
      ctx.lineTo(s * 0.45 - i * s * 0.04, -s * 0.16 * i - s * 0.03);
      ctx.stroke();
    }
  } else if (kind === 'sign') {
    ctx.fillStyle = '#6e4a2a';
    ctx.fillRect(-s * 0.035, -s * 0.8, s * 0.07, s * 0.8);
    ctx.save(); ctx.translate(0, -s * 0.82); ctx.rotate(-0.06);
    ctx.fillStyle = '#e8d9b0';
    rr(ctx, -s * 0.42, -s * 0.16, s * 0.84, s * 0.32, s * 0.04); ctx.fill();
    ctx.strokeStyle = '#8a5a2b'; ctx.lineWidth = Math.max(1.5, s * 0.025);
    rr(ctx, -s * 0.42, -s * 0.16, s * 0.84, s * 0.32, s * 0.04); ctx.stroke();
    ctx.fillStyle = '#7c3f16';
    ctx.font = `900 ${s * 0.17}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(seed % 2 ? 'CRATES →' : '← STACK', 0, s * 0.01);
    ctx.restore();
  } else if (kind === 'bones') {
    ctx.strokeStyle = '#efe6d0'; ctx.lineWidth = Math.max(2, s * 0.045); ctx.lineCap = 'round';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(s * (i - 1.5) * 0.16, 0, s * (0.42 - Math.abs(i - 1.5) * 0.07), Math.PI, 0);
      ctx.stroke();
    }
    ctx.beginPath(); ctx.moveTo(-s * 0.55, 0); ctx.lineTo(s * 0.55, 0); ctx.stroke();
  } else if (kind === 'neon-sign' || kind === 'billboard') {
    ctx.fillStyle = '#1a1e38';
    ctx.fillRect(-s * 0.04, -s * 0.75, s * 0.08, s * 0.75);
    const words = ['STACK!', 'CRATE CO', 'GP →', 'NOODLE BAR', '24H KARTS'];
    const cols = ['#ff4fa3', '#37e0d4', '#ffd97a', '#8b90ff'];
    const col = cols[seed % cols.length];
    ctx.fillStyle = '#10142e';
    rr(ctx, -s * 0.52, -s * 1.18, s * 1.04, s * 0.44, s * 0.06); ctx.fill();
    ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, s * 0.03);
    rr(ctx, -s * 0.52, -s * 1.18, s * 1.04, s * 0.44, s * 0.06); ctx.stroke();
    ctx.fillStyle = col;
    ctx.shadowColor = col; ctx.shadowBlur = s * 0.12;
    ctx.font = `900 ${s * 0.2}px system-ui, sans-serif`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(words[seed % words.length], 0, -s * 0.96);
    ctx.shadowBlur = 0;
  } else if (kind === 'cone') {
    ctx.fillStyle = '#e2603f';
    ctx.beginPath();
    ctx.moveTo(-s * 0.2, 0); ctx.lineTo(0, -s * 0.55); ctx.lineTo(s * 0.2, 0);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f4f1ff';
    ctx.fillRect(-s * 0.115, -s * 0.32, s * 0.23, s * 0.1);
    ctx.fillStyle = '#b5502f';
    ctx.fillRect(-s * 0.26, -s * 0.05, s * 0.52, s * 0.05);
  }
  ctx.restore();
}

// Finish gantry spanning the road: posts, banner, chequered trim, lights.
export function drawGantry(ctx, cx, baseY, roadHalfW, h, label, lights) {
  ctx.save();
  const postW = Math.max(6, roadHalfW * 0.07);
  for (const sx of [-1, 1]) {
    const px = cx + sx * (roadHalfW + postW * 0.4);
    const g = ctx.createLinearGradient(px - postW / 2, 0, px + postW / 2, 0);
    g.addColorStop(0, '#4a4a5a'); g.addColorStop(0.5, '#9aa0b4'); g.addColorStop(1, '#3a3a48');
    ctx.fillStyle = g;
    ctx.fillRect(px - postW / 2, baseY - h, postW, h);
    ctx.fillStyle = '#c73e3a';
    ctx.fillRect(px - postW / 2, baseY - h * 0.55, postW, h * 0.07);
    ctx.fillRect(px - postW / 2, baseY - h * 0.25, postW, h * 0.07);
  }
  const bw = roadHalfW * 2 + postW * 1.6;
  const bh = h * 0.30;
  const by = baseY - h;
  const bg = ctx.createLinearGradient(0, by, 0, by + bh);
  bg.addColorStop(0, '#2b1d5e'); bg.addColorStop(1, '#1a1238');
  ctx.fillStyle = bg;
  rr(ctx, cx - bw / 2, by, bw, bh, bh * 0.12); ctx.fill();
  // chequered trim
  const sq = bh * 0.16;
  for (let i = 0; i * sq < bw; i++) {
    ctx.fillStyle = i % 2 ? '#14101f' : '#f4f1ff';
    ctx.fillRect(cx - bw / 2 + i * sq, by + bh - sq, Math.min(sq, bw - i * sq), sq);
  }
  ctx.fillStyle = '#ffd97a';
  ctx.font = `900 ${bh * 0.52}px system-ui, sans-serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, by + bh * 0.42);
  if (lights !== undefined) {
    for (let i = 0; i < 3; i++) {
      const lx = cx + (i - 1) * bh * 0.55;
      const ly = by + bh + bh * 0.34;
      ctx.fillStyle = '#14101f';
      ctx.beginPath(); ctx.arc(lx, ly, bh * 0.24, 0, Math.PI * 2); ctx.fill();
      const on = lights > i;
      ctx.fillStyle = on ? (lights >= 3 ? '#3fae4a' : '#e23b3b') : '#3a3a48';
      if (on) { ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = bh * 0.3; }
      ctx.beginPath(); ctx.arc(lx, ly, bh * 0.17, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
  }
  ctx.restore();
}
