(async function () {
  "use strict";
  const { esc, slug, accentFor, fmtDate, byText, sortLevels, newestFirst, loadIndex } = PLI;
  const PAGE_SIZE = 5;

  const latestEl = document.getElementById("latest");
  const tilesEl = document.getElementById("tiles");
  const pager = document.getElementById("pager");
  const prev = document.getElementById("prev");
  const next = document.getElementById("next");
  const label = document.getElementById("page-label");

  let items;
  try {
    items = await loadIndex();
  } catch (e) {
    latestEl.outerHTML = `<div class="error">${esc(e.message)}</div>`;
    return;
  }

  if (!items.length) {
    latestEl.outerHTML = `<div class="empty">No interactives have been published yet.</div>`;
    tilesEl.innerHTML = "";
    return;
  }

  /* ---- Latest, paged ---- */
  const latest = [...items].sort(newestFirst);
  const pages = Math.ceil(latest.length / PAGE_SIZE);
  let page = 0;

  function renderLatest() {
    const slice = latest.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);
    latestEl.innerHTML = slice.map(it => `
      <li><a href="interactive.html?id=${encodeURIComponent(it.id)}">
        <span class="date">${esc(fmtDate(it.dateAdded))}</span>
        <span class="subject">${esc(it.subject)}</span>
        <span class="title-line">
          <span class="name">${esc(it.title)}</span>
          <span class="tag">${esc(it.topic)}</span>
          ${sortLevels(it.levels).map(l => `<span class="tag level">${esc(l)}</span>`).join("")}
        </span>
        <span class="arrow" aria-hidden="true">→</span>
      </a></li>`).join("");
    pager.hidden = pages < 2;
    label.textContent = `${page + 1} of ${pages}`;
    prev.disabled = page === 0;
    next.disabled = page >= pages - 1;
  }
  prev.onclick = () => { if (page > 0) { page--; renderLatest(); } };
  next.onclick = () => { if (page < pages - 1) { page++; renderLatest(); } };
  renderLatest();

  /* ---- Subject tiles (alphabetical, only subjects that have interactives) ---- */
  const bySubject = new Map();
  for (const it of items) {
    if (!it.subject) continue;
    if (!bySubject.has(it.subject)) bySubject.set(it.subject, []);
    bySubject.get(it.subject).push(it);
  }
  tilesEl.innerHTML = [...bySubject.keys()].sort(byText).map(subject => {
    const list = bySubject.get(subject);
    const levels = sortLevels([...new Set(list.flatMap(i => i.levels))]);
    return `
      <a class="tile" href="subject.html?subject=${encodeURIComponent(slug(subject))}"
         style="--accent:${accentFor(subject)}" data-initial="${esc(subject[0])}">
        <div>
          <h3>${esc(subject)}</h3>
          <div class="count">${list.length} interactive${list.length === 1 ? "" : "s"}</div>
        </div>
        <div class="tags">${levels.map(l => `<span class="tag level">${esc(l)}</span>`).join("")}</div>
      </a>`;
  }).join("");
})();
