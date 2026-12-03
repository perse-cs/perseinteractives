const cv = document.getElementById("plot");
const ctx = cv.getContext("2d");
const $ = id => document.getElementById(id);
const W = cv.width, H = cv.height;
const RANGE = { xmin: -10, xmax: 10, ymin: -14, ymax: 14 };
const X = x => (x - RANGE.xmin) / (RANGE.xmax - RANGE.xmin) * W;
const Y = y => H - (y - RANGE.ymin) / (RANGE.ymax - RANGE.ymin) * H;

const fmt = n => {
  const r = Math.round(n * 100) / 100;
  return (Object.is(r, -0) ? 0 : r).toString().replace("-", "−");
};

function equation(a, b, c) {
  const term = (k, s, first) => {
    if (k === 0) return "";
    const sign = k < 0 ? (first ? "−" : " − ") : (first ? "" : " + ");
    const mag = Math.abs(k);
    const coef = (mag === 1 && s) ? "" : fmt(mag);
    return sign + coef + s;
  };
  let out = term(a, "x²", true);
  out += term(b, "x", out === "");
  out += term(c, "", out === "");
  return out || "0";
}

function draw() {
  const a = +$("a").value, b = +$("b").value, c = +$("c").value;
  $("aOut").value = fmt(a); $("bOut").value = fmt(b); $("cOut").value = fmt(c);
  $("eq").textContent = equation(a, b, c);

  ctx.clearRect(0, 0, W, H);
  // grid
  ctx.lineWidth = 1;
  for (let x = RANGE.xmin; x <= RANGE.xmax; x++) {
    ctx.strokeStyle = x === 0 ? "#1d2433" : "#eef1f6";
    ctx.beginPath(); ctx.moveTo(X(x), 0); ctx.lineTo(X(x), H); ctx.stroke();
  }
  for (let y = RANGE.ymin; y <= RANGE.ymax; y++) {
    ctx.strokeStyle = y === 0 ? "#1d2433" : "#eef1f6";
    ctx.beginPath(); ctx.moveTo(0, Y(y)); ctx.lineTo(W, Y(y)); ctx.stroke();
  }
  ctx.fillStyle = "#8a93a6"; ctx.font = "12px Segoe UI";
  for (let x = RANGE.xmin + 2; x < RANGE.xmax; x += 2) if (x) ctx.fillText(x, X(x) - 6, Y(0) + 15);
  for (let y = RANGE.ymin + 2; y < RANGE.ymax; y += 2) if (y) ctx.fillText(y, X(0) + 6, Y(y) + 4);

  const f = x => a * x * x + b * x + c;
  const facts = [];

  // symmetry line + vertex
  if (a !== 0) {
    const vx = -b / (2 * a), vy = f(vx);
    if ($("showSym").checked) {
      ctx.setLineDash([6, 6]); ctx.strokeStyle = "#2563eb"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(X(vx), 0); ctx.lineTo(X(vx), H); ctx.stroke(); ctx.setLineDash([]);
    }
    dot(vx, vy, "#2563eb", `(${fmt(vx)}, ${fmt(vy)})`);
    facts.push(["Vertex", `(${fmt(vx)}, ${fmt(vy)})`], ["Symmetry", `x = ${fmt(vx)}`], ["Shape", a > 0 ? "∪ minimum" : "∩ maximum"]);
  } else {
    facts.push(["Shape", "straight line (a = 0)"]);
  }

  // curve
  ctx.strokeStyle = "#dc2626"; ctx.lineWidth = 3; ctx.beginPath();
  for (let px = 0; px <= W; px += 2) {
    const x = RANGE.xmin + px / W * (RANGE.xmax - RANGE.xmin);
    px ? ctx.lineTo(px, Y(f(x))) : ctx.moveTo(px, Y(f(x)));
  }
  ctx.stroke();

  // roots
  const disc = b * b - 4 * a * c;
  facts.push(["Discriminant", `b² − 4ac = ${fmt(disc)}`]);
  let roots = [];
  if (a === 0) { if (b !== 0) roots = [-c / b]; }
  else if (disc > 0) roots = [(-b - Math.sqrt(disc)) / (2 * a), (-b + Math.sqrt(disc)) / (2 * a)].sort((p, q) => p - q);
  else if (disc === 0) roots = [-b / (2 * a)];
  facts.push(["Roots", roots.length ? roots.map(r => `x = ${fmt(r)}`).join(", ") : "no real roots"]);
  facts.push(["y-intercept", `(0, ${fmt(c)})`]);

  if ($("showRoots").checked) {
    roots.forEach(r => dot(r, 0, "#059669", fmt(r)));
    dot(0, c, "#7c3aed", `(0, ${fmt(c)})`);
  }

  $("facts").innerHTML = facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("");
}

function dot(x, y, colour, label) {
  if (y < RANGE.ymin || y > RANGE.ymax || x < RANGE.xmin || x > RANGE.xmax) return;
  ctx.fillStyle = colour; ctx.beginPath(); ctx.arc(X(x), Y(y), 6, 0, Math.PI * 2); ctx.fill();
  ctx.font = "bold 13px Segoe UI"; ctx.fillText(label, X(x) + 9, Y(y) - 9);
}

$("random").onclick = () => {
  const pick = (lo, hi, step) => Math.round((lo + Math.random() * (hi - lo)) / step) * step;
  let a = 0; while (a === 0) a = pick(-2, 2, 0.5);
  $("a").value = a; $("b").value = pick(-6, 6, 1); $("c").value = pick(-8, 8, 1);
  draw();
};
document.querySelectorAll("input").forEach(i => i.addEventListener("input", draw));
draw();
