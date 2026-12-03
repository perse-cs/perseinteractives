(async function () {
  "use strict";
  const { esc, slug, accentFor, fmtDate, byText, sortLevels, newestFirst, loadIndex, thumb, param } = PLI;

  const listing = document.getElementById("listing");
  const levelSel = document.getElementById("level");
  const sortButtons = [...document.querySelectorAll("[data-sort]")];
  const wanted = param("subject") || "";

  let all;
  try { all = await loadIndex(); }
  catch (e) { listing.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }

  const items = all.filter(i => slug(i.subject) === slug(wanted));
  if (!items.length) {
    document.getElementById("subject-title").textContent = "Subject not found";
    listing.innerHTML = `<div class="empty">There are no interactives for this subject yet. <a href="./">Back to all subjects</a>.</div>`;
    return;
  }

  const subject = items[0].subject;
  document.title = `${subject} · Perse Learning Interactives`;
  document.getElementById("subject-title").textContent = subject;
  document.getElementById("crumb-subject").textContent = subject;
  document.getElementById("subject-count").textContent = `${items.length} interactive${items.length === 1 ? "" : "s"}`;
  document.documentElement.style.setProperty("--accent", accentFor(subject));

  for (const l of sortLevels([...new Set(items.flatMap(i => i.levels))])) {
    levelSel.insertAdjacentHTML("beforeend", `<option>${esc(l)}</option>`);
  }

  const state = { sort: sessionStorage.getItem("pli-sort") || "topic", level: "" };

  const card = it => `
    <a class="card" href="interactive.html?id=${encodeURIComponent(it.id)}">
      <div class="thumb" style="--accent:${accentFor(it.subject)}">${thumb(it)}</div>
      <div>
        <h3>${esc(it.title)}</h3>
        <div class="by">${esc(it.author)}${it.dateAdded ? " · " + esc(fmtDate(it.dateAdded)) : ""}</div>
        <div class="tags">
          ${state.sort !== "topic" ? `<span class="tag">${esc(it.topic)}</span>` : ""}
          ${sortLevels(it.levels).map(l => `<span class="tag level">${esc(l)}</span>`).join("")}
          ${it.tags.slice(0, 3).map(t => `<span class="tag subtle">${esc(t)}</span>`).join("")}
        </div>
      </div>
    </a>`;

  function render() {
    sortButtons.forEach(b => b.setAttribute("aria-pressed", String(b.dataset.sort === state.sort)));
    const list = items.filter(i => !state.level || i.levels.includes(state.level));
    if (!list.length) { listing.innerHTML = `<div class="empty">No interactives at this level yet.</div>`; return; }

    if (state.sort === "topic") {
      const groups = new Map();
      for (const it of list) {
        const t = it.topic || "General";
        if (!groups.has(t)) groups.set(t, []);
        groups.get(t).push(it);
      }
      listing.innerHTML = [...groups.keys()].sort(byText).map(t => {
        const g = groups.get(t).sort((a, b) => byText(a.title, b.title));
        return `<div class="topic-group"><h2>${esc(t)} <small>${g.length}</small></h2>
          <div class="cards">${g.map(card).join("")}</div></div>`;
      }).join("");
    } else {
      const sorted = [...list].sort(state.sort === "newest" ? newestFirst : (a, b) => byText(a.title, b.title));
      listing.innerHTML = `<div class="cards">${sorted.map(card).join("")}</div>`;
    }
  }

  sortButtons.forEach(b => b.onclick = () => {
    state.sort = b.dataset.sort;
    sessionStorage.setItem("pli-sort", state.sort);
    render();
  });
  levelSel.onchange = () => { state.level = levelSel.value; render(); };
  render();
})();
