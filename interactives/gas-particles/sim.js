const $ = id => document.getElementById(id);
const cv = $("sim"), ctx = cv.getContext("2d"), hc = $("hist"), hx = hc.getContext("2d");
const W = cv.width, H = cv.height, R = 5;
let particles = [], paused = false, tracing = false, trail = [];
let impulse = 0, samples = [];

const temp = () => +$("temp").value;
const width = () => W * (+$("vol").value) / 100;
const speedFor = T => Math.sqrt(T) * 0.32; // pixels per frame scaling

// Box–Muller for a Maxwell–Boltzmann-like spread of velocities
function gauss() { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
function makeParticle() {
  const s = speedFor(temp()) / Math.SQRT2;
  return { x: R + Math.random() * (width() - 2 * R), y: R + Math.random() * (H - 2 * R), vx: gauss() * s, vy: gauss() * s };
}

function syncCount() {
  const n = +$("num").value;
  while (particles.length < n) particles.push(makeParticle());
  particles.length = n;
}

let lastT = temp();
function rescaleTemp() {
  const T = temp(); if (T === lastT) return;
  const f = Math.sqrt(T / lastT);
  particles.forEach(p => { p.vx *= f; p.vy *= f; });
  lastT = T;
}

function step() {
  const w = width();
  for (const p of particles) {
    p.x += p.vx; p.y += p.vy;
    if (p.x < R) { p.x = R; p.vx = Math.abs(p.vx); impulse += 2 * Math.abs(p.vx); }
    if (p.x > w - R) { p.x = w - R; p.vx = -Math.abs(p.vx); impulse += 2 * Math.abs(p.vx); }
    if (p.y < R) { p.y = R; p.vy = Math.abs(p.vy); impulse += 2 * Math.abs(p.vy); }
    if (p.y > H - R) { p.y = H - R; p.vy = -Math.abs(p.vy); impulse += 2 * Math.abs(p.vy); }
  }
  // simple elastic collisions between particles (equal masses)
  for (let i = 0; i < particles.length; i++) for (let j = i + 1; j < particles.length; j++) {
    const a = particles[i], b = particles[j], dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
    if (d2 < 4 * R * R && d2 > 0) {
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel > 0) { a.vx -= rel * nx; a.vy -= rel * ny; b.vx += rel * nx; b.vy += rel * ny; }
    }
  }
  const perim = 2 * (w + H);
  samples.push(impulse / perim); impulse = 0;
  if (samples.length > 240) samples.shift();
}

function draw() {
  const w = width();
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = "#f0fdf4"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, w, H);
  ctx.fillStyle = "#6b7280"; ctx.fillRect(w, 0, 10, H); // piston
  ctx.strokeStyle = "#065f46"; ctx.lineWidth = 4; ctx.strokeRect(2, 2, w - 2, H - 4);
  const T = temp(), hot = Math.min(1, (T - 50) / 950);
  ctx.fillStyle = `rgb(${Math.round(37 + 200 * hot)}, ${Math.round(99 - 40 * hot)}, ${Math.round(235 - 190 * hot)})`;
  for (const p of particles) { ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, Math.PI * 2); ctx.fill(); }
  if (tracing && particles[0]) {
    trail.push([particles[0].x, particles[0].y]); if (trail.length > 300) trail.shift();
    ctx.strokeStyle = "rgba(234, 88, 12, .6)"; ctx.lineWidth = 1.5; ctx.beginPath();
    trail.forEach(([x, y], i) => i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)); ctx.stroke();
    ctx.fillStyle = "#ea580c"; ctx.beginPath(); ctx.arc(particles[0].x, particles[0].y, R + 2, 0, Math.PI * 2); ctx.fill();
  }
}

function drawHist() {
  const bins = new Array(24).fill(0), max = speedFor(1000) * 2.2;
  particles.forEach(p => { const s = Math.hypot(p.vx, p.vy); bins[Math.min(23, Math.floor(s / max * 24))]++; });
  const peak = Math.max(...bins, 1), bw = hc.width / 24;
  hx.clearRect(0, 0, hc.width, hc.height);
  hx.fillStyle = "#34d399";
  bins.forEach((b, i) => hx.fillRect(i * bw + 1, hc.height - 20 - b / peak * (hc.height - 30), bw - 2, b / peak * (hc.height - 30)));
  hx.fillStyle = "#047857"; hx.font = "13px Trebuchet MS"; hx.fillText("slow", 2, hc.height - 4); hx.fillText("fast", hc.width - 30, hc.height - 4);
}

function readouts() {
  $("tempOut").value = temp() + " K"; $("numOut").value = particles.length; $("volOut").value = $("vol").value + "%";
  const p = samples.reduce((a, b) => a + b, 0) / Math.max(1, samples.length) * 1000;
  $("p").textContent = p.toFixed(1);
  $("k").textContent = (p * (+$("vol").value) / (particles.length * temp()) * 10).toFixed(2);
}

let frame = 0;
function loop() {
  syncCount(); rescaleTemp();
  if (!paused) step();
  draw();
  if (frame++ % 6 === 0) { drawHist(); readouts(); }
  requestAnimationFrame(loop);
}
$("vol").oninput = () => particles.forEach(p => { p.x = Math.min(p.x, width() - R); });
$("pause").onclick = () => { paused = !paused; $("pause").textContent = paused ? "Play" : "Pause"; };
$("trace").onclick = () => { tracing = !tracing; trail = []; $("trace").textContent = tracing ? "Stop tracing" : "Trace one particle"; };
loop();
