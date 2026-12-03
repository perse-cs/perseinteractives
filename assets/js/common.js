/* Shared helpers for the public pages. Plain JS, no build step. */
(function () {
  "use strict";

  // Order used whenever levels are listed. Add to this list to offer a new level in /configure.
  const LEVEL_ORDER = ["KS3", "GCSE", "IGCSE", "A Level", "IB", "Beyond A Level"];

  // Muted accents that sit comfortably alongside Perse purple.
  const ACCENTS = ["#5c338e", "#2f6f73", "#a0612a", "#3f5a8a", "#6b7d3a", "#8f3b5c", "#4b4f8f", "#7a5a2f"];

  function esc(s) {
    return String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function slug(s) {
    return String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
      .replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  }

  function hash(s) {
    let h = 0;
    for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return h;
  }

  function accentFor(subject) { return ACCENTS[hash(slug(subject)) % ACCENTS.length]; }

  function fmtDate(iso) {
    if (!iso) return "";
    const d = new Date(iso + (iso.length === 10 ? "T00:00:00" : ""));
    if (isNaN(d)) return iso;
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  }

  function param(name) { return new URLSearchParams(location.search).get(name); }

  function byText(a, b) { return String(a).localeCompare(String(b), "en", { sensitivity: "base", numeric: true }); }

  function sortLevels(levels) {
    return [...levels].sort((a, b) => {
      const ia = LEVEL_ORDER.indexOf(a), ib = LEVEL_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || byText(a, b);
    });
  }

  function newestFirst(a, b) {
    return String(b.dateAdded || "").localeCompare(String(a.dateAdded || "")) || byText(a.title, b.title);
  }

  async function loadIndex(base = "") {
    const res = await fetch(base + "metadata/index.json", { cache: "no-cache" });
    if (!res.ok) throw new Error("Could not load metadata/index.json (" + res.status + ")");
    const data = await res.json();
    return (data.interactives || []).map(normalise);
  }

  function normalise(it) {
    return {
      ...it,
      levels: Array.isArray(it.levels) ? it.levels : (it.levels ? [it.levels] : []),
      tags: Array.isArray(it.tags) ? it.tags : [],
    };
  }

  function initials(text) {
    return String(text || "?").split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join("");
  }

  /** Thumbnail markup: the preview image, falling back to a branded placeholder. */
  function thumb(item, base = "") {
    const ph = `<div class="ph" style="--accent:${accentFor(item.subject)}">${esc(initials(item.title))}</div>`;
    if (!item.preview) return ph;
    return `<img src="${esc(base + item.preview)}" alt="Preview of ${esc(item.title)}" loading="lazy"
      onerror="this.outerHTML=this.nextElementSibling.innerHTML"><template>${ph}</template>`;
  }

  function paragraphs(text) {
    return String(text || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean)
      .map(p => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  }

  window.PLI = { esc, slug, accentFor, fmtDate, param, byText, sortLevels, newestFirst, loadIndex, thumb, paragraphs, initials, LEVEL_ORDER };
})();
