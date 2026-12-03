const $ = id => document.getElementById(id);
const cv = $("chart"), ctx = cv.getContext("2d");
const W = cv.width, H = cv.height, PAD = { l: 70, r: 30, t: 30, b: 60 };
const X = q => PAD.l + q / 100 * (W - PAD.l - PAD.r);
const Y = p => H - PAD.b - p / 100 * (H - PAD.t - PAD.b);

// Demand: P = 85 − 0.75(Q − sD)    Supply: P = 10 + 0.65(Q − sS)
const demandP = (q, s) => 85 - 0.75 * (q - s);
const supplyP = (q, s) => 10 + 0.65 * (q - s);
const demandQ = (p, s) => (85 - p) / 0.75 + s;
const supplyQ = (p, s) => (p - 10) / 0.65 + s;
function equilibrium(sD, sS) {
  const q = (75 + 0.75 * sD + 0.65 * sS) / 1.4;
  return { q, p: demandP(q, sD) };
}

const SCENARIOS = [
  ["Incomes rise", 18, 0, "Higher incomes raise demand for a normal good: demand shifts right, so equilibrium price and quantity both rise."],
  ["Substitute gets cheaper", -16, 0, "Consumers switch to the cheaper substitute: demand shifts left, so price and quantity both fall."],
  ["New technology", 0, 20, "Lower costs of production mean firms supply more at every price: supply shifts right, price falls and quantity rises."],
  ["Indirect tax", 0, -15, "A tax raises firms' costs: supply shifts left (up), price rises and quantity falls."],
  ["Bad harvest + fashion trend", 14, -18, "Demand rises and supply falls together: price rises a lot, but the change in quantity depends on the sizes of the shifts."],
];

function polygon(points, fill) {
  ctx.fillStyle = fill; ctx.beginPath();
  points.forEach(([q, p], i) => i ? ctx.lineTo(X(q), Y(p)) : ctx.moveTo(X(q), Y(p)));
  ctx.closePath(); ctx.fill();
}
function line(q1, p1, q2, p2, colour, width = 3, dash = []) {
  ctx.strokeStyle = colour; ctx.lineWidth = width; ctx.setLineDash(dash);
  ctx.beginPath(); ctx.moveTo(X(q1), Y(p1)); ctx.lineTo(X(q2), Y(p2)); ctx.stroke(); ctx.setLineDash([]);
}
function curve(fn, s, colour, width, dash, label) {
  const pts = [];
  for (let q = 0; q <= 100; q += 1) { const p = fn(q, s); if (p >= 0 && p <= 100) pts.push([q, p]); }
  if (pts.length < 2) return;
  line(pts[0][0], pts[0][1], pts.at(-1)[0], pts.at(-1)[1], colour, width, dash);
  if (label) { ctx.fillStyle = colour; ctx.font = "bold 18px Helvetica Neue, Arial"; const [q, p] = pts.at(-1); ctx.fillText(label, X(q) + 6, Y(p) + (fn === demandP ? -6 : 18)); }
}

function draw() {
  const sD = +$("dShift").value, sS = +$("sShift").value;
  $("dOut").value = (sD > 0 ? "+" : "") + sD; $("sOut").value = (sS > 0 ? "+" : "") + sS;
  $("cOut").value = "£" + $("ceil").value;
  ctx.clearRect(0, 0, W, H);

  const e = equilibrium(sD, sS);
  const ceilOn = $("ceilOn").checked, ceil = +$("ceil").value;
  const binding = ceilOn && ceil < e.p;
  const traded = binding ? Math.max(0, Math.min(supplyQ(ceil, sS), demandQ(ceil, sD))) : e.q;
  const price = binding ? ceil : e.p;

  // surplus shading
  if ($("showSurplus").checked && traded > 0) {
    const dTop = demandP(0, sD) <= 100 ? [0, demandP(0, sD)] : [demandQ(100, sD), 100];
    const sBot = supplyP(0, sS) >= 0 ? [0, supplyP(0, sS)] : [supplyQ(0, sS), 0];
    polygon([[0, price], dTop, [traded, demandP(traded, sD)], [traded, price]], "rgba(59, 130, 246, .18)");
    polygon([[0, price], [traded, price], [traded, supplyP(traded, sS)], sBot, [0, sBot[1]]], "rgba(234, 179, 8, .22)");
  }

  // axes
  ctx.strokeStyle = "#334155"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(X(0), Y(100)); ctx.lineTo(X(0), Y(0)); ctx.lineTo(X(100), Y(0)); ctx.stroke();
  ctx.fillStyle = "#334155"; ctx.font = "16px Helvetica Neue, Arial";
  ctx.fillText("Price (£)", 8, Y(100) - 8); ctx.fillText("Quantity", X(100) - 70, Y(0) + 40);

  // original curves (ghost) and current
  if (sD) curve(demandP, 0, "#94a3b8", 2, [6, 6], "D₀");
  if (sS) curve(supplyP, 0, "#94a3b8", 2, [6, 6], "S₀");
  curve(demandP, sD, "#2563eb", 3.5, [], sD ? "D₁" : "D");
  curve(supplyP, sS, "#dc2626", 3.5, [], sS ? "S₁" : "S");

  // equilibrium guides
  line(0, e.p, e.q, e.p, "#0f766e", 1.5, [4, 4]); line(e.q, 0, e.q, e.p, "#0f766e", 1.5, [4, 4]);
  ctx.fillStyle = "#0f766e"; ctx.beginPath(); ctx.arc(X(e.q), Y(e.p), 7, 0, Math.PI * 2); ctx.fill();
  ctx.font = "bold 15px Helvetica Neue, Arial";
  ctx.fillText("P* " + e.p.toFixed(1), X(0) + 6, Y(e.p) - 6); ctx.fillText("Q* " + e.q.toFixed(1), X(e.q) + 6, Y(0) - 8);

  if (ceilOn) {
    line(0, ceil, 100, ceil, "#7c3aed", 2.5);
    ctx.fillStyle = "#7c3aed"; ctx.fillText("Max price £" + ceil, X(70), Y(ceil) - 8);
    if (binding) {
      const qs = supplyQ(ceil, sS), qd = demandQ(ceil, sD);
      line(qs, ceil - 3, qd, ceil - 3, "#7c3aed", 6);
      ctx.fillText("Shortage " + (qd - qs).toFixed(1), X((qs + qd) / 2) - 40, Y(ceil) + 26);
    }
  }

  // stats
  const cs = integrate(q => demandP(q, sD) - price, traded);
  const ps = integrate(q => price - Math.max(0, supplyP(q, sS)), traded);
  $("pe").textContent = "£" + price.toFixed(2); $("qe").textContent = traded.toFixed(1);
  $("cs").textContent = cs.toFixed(0); $("ps").textContent = ps.toFixed(0);
}
function integrate(f, upto) { let s = 0; const n = 200; for (let i = 0; i < n; i++) s += Math.max(0, f((i + .5) / n * upto)) * upto / n; return s; }

$("scenarios").innerHTML = SCENARIOS.map((s, i) => `<button data-i="${i}">${s[0]}</button>`).join("");
$("scenarios").onclick = e => {
  const b = e.target.closest("button"); if (!b) return;
  const [, d, s, text] = SCENARIOS[+b.dataset.i];
  $("dShift").value = d; $("sShift").value = s; $("explain").textContent = text; draw();
};
$("reset").onclick = () => { $("dShift").value = 0; $("sShift").value = 0; $("ceilOn").checked = false; $("explain").textContent = "Pick a scenario, or move the sliders yourself."; draw(); };
document.querySelectorAll("input").forEach(i => i.addEventListener("input", draw));
draw();
