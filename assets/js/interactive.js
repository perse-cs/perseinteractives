(async function () {
  "use strict";
  const { esc, slug, accentFor, fmtDate, sortLevels, loadIndex, thumb, param, paragraphs } = PLI;

  const root = document.getElementById("detail");
  const crumbs = document.getElementById("crumbs");
  const id = param("id");

  let items;
  try { items = await loadIndex(); }
  catch (e) { root.innerHTML = `<div class="error">${esc(e.message)}</div>`; return; }

  const it = items.find(i => i.id === id);
  if (!it) {
    root.innerHTML = `<div class="empty" style="margin-top:24px">Sorry, that interactive could not be found. <a href="./">Back to the home page</a>.</div>`;
    return;
  }

  document.title = `${it.title} · Perse Learning Interactives`;
  const subjectHref = `subject.html?subject=${encodeURIComponent(slug(it.subject))}`;
  crumbs.innerHTML = `<a href="./">Home</a><span>/</span><a href="${subjectHref}">${esc(it.subject)}</a><span>/</span><b>${esc(it.title)}</b>`;

  const open = `href="${esc(it.entry)}" target="_blank" rel="noopener"`;
  root.innerHTML = `
    <article class="detail" style="--accent:${accentFor(it.subject)}">
      <a class="shot" ${open} aria-label="Open ${esc(it.title)} in a new tab">${thumb(it)}</a>
      <div>
        <div class="kicker">${esc(it.subject)} · ${esc(it.topic)}</div>
        <h1>${esc(it.title)}</h1>
        ${it.author ? `<div class="author">${esc(it.author)}</div>` : ""}
        <div class="tags">
          ${sortLevels(it.levels).map(l => `<span class="tag level">${esc(l)}</span>`).join("")}
          <span class="tag">${esc(it.topic)}</span>
          ${it.tags.map(t => `<span class="tag subtle">${esc(t)}</span>`).join("")}
        </div>
        <div class="intro">${paragraphs(it.introduction)}</div>
        ${it.instructions ? `<h4>How to use it</h4><div class="instructions">${esc(it.instructions)}</div>` : ""}
        <div class="open-row">
          <a class="btn" ${open}>Open interactive <span aria-hidden="true">↗</span></a>
          <span class="muted small">Opens in a new tab</span>
        </div>
        ${it.dateAdded ? `<div class="meta">Added ${esc(fmtDate(it.dateAdded))}</div>` : ""}
      </div>
    </article>`;
})();
