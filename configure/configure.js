/* /configure — edits metadata in a local clone of the repository using the
   File System Access API (Edge / Chrome). Nothing is sent to a server. */
(function () {
  "use strict";
  const { esc, slug, byText, sortLevels, newestFirst, LEVEL_ORDER, accentFor, initials, fmtDate } = PLI;
  const $ = id => document.getElementById(id);
  const IMG_TYPES = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif" };
  const SKIP_DIRS = new Set([".git", "node_modules", ".DS_Store"]);

  let root = null;          // FileSystemDirectoryHandle for the repository root
  let items = [];           // metadata records
  let objectUrls = [];      // thumbnails to revoke on re-render

  /* ================= small storage helper (remembers the folder) ================= */
  function db() {
    return new Promise((res, rej) => {
      const r = indexedDB.open("pli-configure", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("kv");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function kv(key, value) {
    const d = await db();
    return new Promise(res => {
      const tx = d.transaction("kv", value === undefined ? "readonly" : "readwrite").objectStore("kv");
      const req = value === undefined ? tx.get(key) : (value === null ? tx.delete(key) : tx.put(value, key));
      req.onsuccess = () => res(req.result);
      req.onerror = () => res(undefined);
    });
  }

  /* ================= file helpers ================= */
  async function dirAt(base, path, create = false) {
    let d = base;
    for (const part of path.split("/").filter(Boolean)) d = await d.getDirectoryHandle(part, { create });
    return d;
  }
  async function fileAt(base, path) {
    const parts = path.split("/").filter(Boolean);
    const name = parts.pop();
    const dir = await dirAt(base, parts.join("/"));
    return dir.getFileHandle(name);
  }
  async function exists(path) {
    try { await fileAt(root, path); return true; } catch { return false; }
  }
  async function writeFile(dir, name, data) {
    const fh = await dir.getFileHandle(name, { create: true });
    const w = await fh.createWritable();
    await w.write(data);
    await w.close();
  }
  async function removeIfExists(dir, name) {
    try { await dir.removeEntry(name); } catch { /* not there */ }
  }
  async function copyDir(src, dest) {
    for await (const [name, h] of src.entries()) {
      if (SKIP_DIRS.has(name)) continue;
      if (h.kind === "file") await writeFile(dest, name, await h.getFile());
      else await copyDir(h, await dest.getDirectoryHandle(name, { create: true }));
    }
  }
  async function entryExists(dir, name) {
    try { await dir.getFileHandle(name); return true; } catch { }
    try { await dir.getDirectoryHandle(name); return true; } catch { }
    return false;
  }
  async function freeName(dir, name) {
    if (!(await entryExists(dir, name))) return name;
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name, ext = dot > 0 ? name.slice(dot) : "";
    for (let i = 2; ; i++) if (!(await entryExists(dir, `${stem}-${i}${ext}`))) return `${stem}-${i}${ext}`;
  }
  const isHtml = n => /\.html?$/i.test(n);

  /* ================= folder layout: interactives/<Subject>/<KS>/<item> ================= */
  const LEVEL_DIR_RE = /^(KS\d|Post-16|Other)$/i;
  const LEVEL_DIR = { "KS3": "KS3", "GCSE": "KS4", "IGCSE": "KS4", "A Level": "KS5", "IB": "KS5", "Beyond A Level": "Post-16" };
  /** Folder an interactive belongs in, from its subject and lowest level, e.g. "interactives/Economics/KS5". */
  function homeFolder(subject, levels) {
    const s = String(subject || "").trim().replace(/[\\/:*?"<>|]+/g, "-") || "Other";
    const first = sortLevels([...levels])[0];
    return `interactives/${s}/${LEVEL_DIR[first] || (LEVEL_DIR_RE.test(first || "") ? first : "Other")}`;
  }
  /** Move a file or folder (path relative to root) into destPath; returns the new path. */
  async function moveEntry(path, destPath) {
    const parts = path.split("/");
    const name = parts.pop();
    const srcDir = await dirAt(root, parts.join("/"));
    const destDir = await dirAt(root, destPath, true);
    const newName = await freeName(destDir, name);
    let isDir = false;
    try { await srcDir.getDirectoryHandle(name); isDir = true; } catch { }
    if (isDir) {
      await copyDir(await srcDir.getDirectoryHandle(name), await destDir.getDirectoryHandle(newName, { create: true }));
      await srcDir.removeEntry(name, { recursive: true });
    } else {
      await writeFile(destDir, newName, await (await srcDir.getFileHandle(name)).getFile());
      await srcDir.removeEntry(name);
    }
    return `${destPath}/${newName}`;
  }

  /* ================= connection ================= */
  async function verify(handle, ask) {
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    return ask && (await handle.requestPermission(opts)) === "granted";
  }

  async function useFolder(handle) {
    // Help if someone picked the metadata folder itself rather than the repository root.
    if (handle.name === "metadata" || handle.name === "interactives") {
      toast(`Please choose the folder that contains "${handle.name}" (the repository root), not "${handle.name}" itself.`, true);
      return false;
    }
    let hasIndex = await entryExists(handle, "index.html");
    let hasMeta = await entryExists(handle, "metadata");
    if (!hasIndex && !hasMeta) {
      toast("That folder doesn't look like the site — choose the repository root folder.", true);
      return false;
    }
    root = handle;
    await dirAt(root, "metadata/previews", true);
    await dirAt(root, "interactives", true);
    await kv("root", handle);
    $("connect").hidden = true;
    $("dash").hidden = false;
    $("folder-name").textContent = handle.name;
    await refresh();
    return true;
  }

  $("connect-btn").onclick = async () => {
    try {
      const h = await showDirectoryPicker({ id: "pli-site", mode: "readwrite" });
      if (await verify(h, true)) await useFolder(h);
    } catch (e) { if (e.name !== "AbortError") toast(e.message, true); }
  };

  $("disconnect").onclick = async e => {
    e.preventDefault();
    await kv("root", null);
    root = null;
    $("dash").hidden = true; $("connect").hidden = false; $("reconnect-btn").hidden = true;
  };

  async function init() {
    if (!("showDirectoryPicker" in window)) {
      $("unsupported").hidden = false;
      $("connect-btn").disabled = true;
      return;
    }
    const saved = await kv("root").catch(() => null);
    if (!saved) return;
    if (await verify(saved, false)) { await useFolder(saved); return; }
    const b = $("reconnect-btn");
    b.hidden = false;
    b.textContent = `Reconnect to “${saved.name}”`;
    b.onclick = async () => { if (await verify(saved, true)) await useFolder(saved); };
  }

  /* ================= reading & listing ================= */
  async function readAll() {
    const meta = await dirAt(root, "metadata");
    const out = [];
    for await (const [name, h] of meta.entries()) {
      if (h.kind !== "file" || !name.endsWith(".json") || name === "index.json") continue;
      try {
        const rec = JSON.parse(await (await h.getFile()).text());
        rec.id = rec.id || name.replace(/\.json$/, "");
        rec.levels = Array.isArray(rec.levels) ? rec.levels : (rec.levels ? [rec.levels] : []);
        rec.tags = Array.isArray(rec.tags) ? rec.tags : [];
        out.push(rec);
      } catch (e) { toast(`Couldn't read metadata/${name}: ${e.message}`, true); }
    }
    return out;
  }

  async function rebuildIndex(list = items) {
    const sorted = [...list].sort(newestFirst);
    const data = { generated: new Date().toISOString().replace(/\.\d+Z$/, "Z"), count: sorted.length, interactives: sorted };
    await writeFile(await dirAt(root, "metadata"), "index.json", JSON.stringify(data, null, 2) + "\n");
  }

  async function refresh() {
    items = await readAll();
    renderTable();
    fillDatalists();
    await findUnlisted();
  }

  async function thumbHtml(it) {
    if (it.preview) {
      try {
        const f = await (await fileAt(root, it.preview)).getFile();
        const url = URL.createObjectURL(f); objectUrls.push(url);
        return `<img src="${url}" alt="">`;
      } catch { }
    }
    return `<div class="ph" style="--accent:${accentFor(it.subject)}">${esc(initials(it.title))}</div>`;
  }

  async function renderTable() {
    objectUrls.forEach(URL.revokeObjectURL); objectUrls = [];
    const rows = $("rows");
    if (!items.length) { rows.innerHTML = `<tr><td colspan="7" class="muted" style="padding:28px;text-align:center">No interactives yet — click “Add interactive”.</td></tr>`; return; }
    const sorted = [...items].sort((a, b) => byText(a.subject, b.subject) || byText(a.topic, b.topic) || byText(a.title, b.title));
    const html = [];
    for (const it of sorted) {
      const ok = it.entry && await exists(it.entry);
      html.push(`<tr>
        <td><div class="thumb">${await thumbHtml(it)}</div></td>
        <td><div class="t">${esc(it.title)}</div><div class="muted small">${esc(it.author || "")}</div></td>
        <td>${esc(it.subject)} · ${esc(it.topic)}</td>
        <td>${sortLevels(it.levels).map(l => `<span class="tag level">${esc(l)}</span>`).join(" ")}</td>
        <td class="small">${esc(fmtDate(it.dateAdded))}</td>
        <td>${ok ? `<span class="ok" title="${esc(it.entry)}">✓ found</span>` : `<span class="missing" title="${esc(it.entry || "")}">missing</span>`}</td>
        <td class="actions">
          <a class="btn secondary small" href="../interactive.html?id=${encodeURIComponent(it.id)}" target="_blank" rel="noopener">View</a>
          <button class="btn secondary small" data-edit="${esc(it.id)}">Edit</button>
          <button class="btn danger small" data-del="${esc(it.id)}">Delete</button>
        </td></tr>`);
    }
    rows.innerHTML = html.join("");
  }

  $("rows").onclick = e => {
    const ed = e.target.closest("[data-edit]"), del = e.target.closest("[data-del]");
    if (ed) openEditor(items.find(i => i.id === ed.dataset.edit));
    if (del) removeItem(items.find(i => i.id === del.dataset.del));
  };

  function fillDatalists() {
    const set = arr => [...new Set(arr.filter(Boolean))].sort(byText).map(v => `<option value="${esc(v)}">`).join("");
    $("dl-subjects").innerHTML = set(items.map(i => i.subject));
    $("dl-authors").innerHTML = set(items.map(i => i.author));
    $("dl-tags").innerHTML = set(items.flatMap(i => i.tags));
    updateTopicList();
  }
  function updateTopicList() {
    const s = slug($("f-subject").value);
    const topics = items.filter(i => !s || slug(i.subject) === s).map(i => i.topic);
    $("dl-topics").innerHTML = [...new Set(topics.filter(Boolean))].sort(byText).map(v => `<option value="${esc(v)}">`).join("");
  }

  /** Interactives sitting in /interactives that no metadata file points at.
      Layout is interactives/<Subject>/<KS>/<item>, but anything placed directly in
      interactives/ (or a subject folder) is found too. A folder is treated as a
      container (subject or key-stage folder) if it has no .html files of its own
      or is named like a key stage; otherwise it is a folder interactive. */
  async function findUnlisted() {
    const used = items.map(i => i.entry || "");
    const found = [];
    async function walk(dir, rel, depth) {
      for await (const [name, h] of dir.entries()) {
        if (SKIP_DIRS.has(name)) continue;
        const p = `${rel}${name}`;
        if (h.kind === "file" && isHtml(name)) {
          if (!used.includes(p)) found.push({ path: p, label: p.slice(13), handle: h });
        } else if (h.kind === "directory") {
          const prefix = p + "/";
          const pages = await htmlFilesIn(h);
          const container = depth < 3 && (!pages.length || LEVEL_DIR_RE.test(name));
          if (container) { await walk(h, prefix, depth + 1); continue; }
          if (used.some(u => u.startsWith(prefix))) continue;
          found.push({ path: prefix + pickDefault(pages), label: prefix.slice(13), handle: h, pages });
        }
      }
    }
    await walk(await dirAt(root, "interactives"), "interactives/", 0);
    found.sort((a, b) => byText(a.label, b.label));
    $("unlisted").hidden = !found.length;
    $("unlisted-list").innerHTML = found.map((f, i) =>
      `<li><code>interactives/${esc(f.label)}</code><button class="btn small" data-add="${i}">Add to site</button></li>`).join("");
    $("unlisted-list").onclick = e => {
      const b = e.target.closest("[data-add]"); if (!b) return;
      const f = found[+b.dataset.add];
      openEditor(null, { path: f.path, pages: f.pages, folderPath: f.pages ? f.path.slice(0, f.path.lastIndexOf("/") + 1) : null });
    };
  }

  async function htmlFilesIn(dirHandle) {
    const pages = [];
    for await (const [n, h] of dirHandle.entries()) if (h.kind === "file" && isHtml(n)) pages.push(n);
    return pages.sort(byText);
  }
  const pickDefault = pages => pages.find(p => /^index\.html?$/i.test(p)) || pages[0];

  /* ================= editor ================= */
  const dlg = $("editor");
  const F = {
    title: $("f-title"), id: $("f-id"), subject: $("f-subject"), topic: $("f-topic"), tags: $("f-tags"),
    author: $("f-author"), date: $("f-date"), intro: $("f-intro"), instructions: $("f-instructions"),
  };
  let editing = null;       // the record being edited (null = new)
  let entry = null;         // { path, folderPath, pages }
  let image = null;         // { blob, url } new image, or { keep: true }, or null
  let idTouched = false;

  // Level checkboxes: standard list plus anything already used.
  function renderLevels(selected) {
    const all = sortLevels([...new Set([...LEVEL_ORDER, ...items.flatMap(i => i.levels), ...selected])]);
    $("f-levels").innerHTML = all.map(l =>
      `<label><input type="checkbox" value="${esc(l)}" ${selected.includes(l) ? "checked" : ""}> ${esc(l)}</label>`).join("");
  }

  function setEntry(e) {
    entry = e;
    const el = $("entry-path");
    el.textContent = e ? e.path : "No file chosen";
    el.classList.toggle("set", !!e);
    const choice = $("entry-choice");
    if (e && e.pages && e.pages.length > 1) {
      choice.hidden = false;
      $("entry-select").innerHTML = e.pages.map(p => `<option ${e.path.endsWith("/" + p) ? "selected" : ""}>${esc(p)}</option>`).join("");
    } else choice.hidden = true;
  }
  $("entry-select").onchange = () => {
    entry.path = entry.folderPath + $("entry-select").value;
    $("entry-path").textContent = entry.path;
  };

  function setImage(img) {
    if (image && image.url && image.blob) URL.revokeObjectURL(image.url);
    image = img;
    const el = $("preview-img");
    el.hidden = !img; el.src = img ? img.url : "";
    $("drop-text").hidden = !!img;
    $("clear-image").hidden = !img;
  }

  async function openEditor(rec, preset) {
    editing = rec || null;
    idTouched = !!rec;
    $("ed-title").textContent = rec ? "Edit interactive" : "Add interactive";
    $("ed-error").textContent = "";
    dlg.querySelectorAll(".invalid").forEach(x => x.classList.remove("invalid"));
    F.title.value = rec?.title || "";
    F.id.value = rec?.id || "";
    F.id.readOnly = !!rec;
    F.subject.value = rec?.subject || "";
    F.topic.value = rec?.topic || "";
    F.tags.value = (rec?.tags || []).join(", ");
    F.author.value = rec?.author || localStorage.getItem("pli-last-author") || "";
    F.date.value = rec?.dateAdded || new Date().toISOString().slice(0, 10);
    F.intro.value = rec?.introduction || "";
    F.instructions.value = rec?.instructions || "";
    renderLevels(rec?.levels || []);
    updateTopicList();
    setEntry(rec?.entry ? { path: rec.entry } : null);
    setImage(null);
    if (rec?.preview) {
      try {
        const f = await (await fileAt(root, rec.preview)).getFile();
        setImage({ keep: true, url: URL.createObjectURL(f) });
      } catch { }
    }
    if (preset) { setEntry(preset); await prefillFromHtml(preset.path); }
    dlg.showModal();
    (rec ? F.title : (preset ? F.title : $("pick-file"))).focus();
  }

  F.title.addEventListener("input", () => { if (!idTouched && !editing) F.id.value = slug(F.title.value); });
  F.id.addEventListener("input", () => { idTouched = true; });
  F.subject.addEventListener("input", updateTopicList);

  /** Read <title> and <meta name="description"> from the chosen page to save typing. */
  async function prefillFromHtml(path) {
    try {
      const text = await (await (await fileAt(root, path)).getFile()).text();
      const doc = new DOMParser().parseFromString(text, "text/html");
      const t = doc.querySelector("title")?.textContent.trim();
      const d = doc.querySelector('meta[name="description"]')?.getAttribute("content")?.trim();
      if (t && !F.title.value) { F.title.value = t; if (!idTouched) F.id.value = slug(t); }
      if (d && !F.intro.value) F.intro.value = d;
    } catch { }
  }

  /** Work out where a picked file/folder lives in the repo, copying it into interactives/ if needed. */
  async function placeInRepo(handle) {
    const rel = await root.resolve(handle);
    if (rel) return rel;
    const what = handle.kind === "directory" ? "folder" : "file";
    if (!confirm(`“${handle.name}” is outside the site folder.\n\nCopy this ${what} into the site's “interactives” folder?`)) return null;
    const dest = await dirAt(root, "interactives");
    const name = await freeName(dest, handle.name);
    if (handle.kind === "directory") await copyDir(handle, await dest.getDirectoryHandle(name, { create: true }));
    else await writeFile(dest, name, await handle.getFile());
    toast(`Copied into interactives/${name}`);
    return ["interactives", name];
  }

  $("pick-file").onclick = async () => {
    try {
      const [h] = await showOpenFilePicker({
        id: "pli-pick", startIn: await dirAt(root, "interactives"),
        types: [{ description: "Web page", accept: { "text/html": [".html", ".htm"] } }],
      });
      const parts = await placeInRepo(h);
      if (!parts) return;
      const path = parts.join("/");
      setEntry({ path });
      await prefillFromHtml(path);
    } catch (e) { if (e.name !== "AbortError") toast(e.message, true); }
  };

  $("pick-folder").onclick = async () => {
    try {
      const h = await showDirectoryPicker({ id: "pli-pick", startIn: await dirAt(root, "interactives") });
      const pages = await htmlFilesIn(h);
      if (!pages.length) { toast("That folder has no .html file in it.", true); return; }
      const parts = await placeInRepo(h);
      if (!parts) return;
      const folderPath = parts.join("/") + "/";
      const path = folderPath + pickDefault(pages);
      setEntry({ path, folderPath, pages });
      await prefillFromHtml(path);
    } catch (e) { if (e.name !== "AbortError") toast(e.message, true); }
  };

  /* ---- preview image: paste, drop or pick ---- */
  function takeImage(blob) {
    if (!blob || !IMG_TYPES[blob.type]) { toast("Please use a PNG, JPG, WebP or GIF image.", true); return; }
    setImage({ blob, url: URL.createObjectURL(blob) });
  }
  document.addEventListener("paste", e => {
    if (!dlg.open) return;
    const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith("image/"));
    if (item) { e.preventDefault(); takeImage(item.getAsFile()); }
  });
  const drop = $("drop");
  drop.addEventListener("dragover", e => { e.preventDefault(); drop.classList.add("over"); });
  drop.addEventListener("dragleave", () => drop.classList.remove("over"));
  drop.addEventListener("drop", e => {
    e.preventDefault(); drop.classList.remove("over");
    const f = [...e.dataTransfer.files].find(f => f.type.startsWith("image/"));
    if (f) takeImage(f);
  });
  $("pick-image").onclick = async () => {
    try {
      const [h] = await showOpenFilePicker({ id: "pli-img", types: [{ description: "Images", accept: { "image/*": [".png", ".jpg", ".jpeg", ".webp", ".gif"] } }] });
      takeImage(await h.getFile());
    } catch (e) { if (e.name !== "AbortError") toast(e.message, true); }
  };
  $("clear-image").onclick = () => setImage(null);

  /* ---- save ---- */
  const close = () => { setImage(null); dlg.close(); };
  $("ed-close").onclick = close;
  $("ed-cancel").onclick = close;

  $("form").addEventListener("submit", async e => {
    e.preventDefault();
    const err = $("ed-error");
    err.textContent = "";
    dlg.querySelectorAll(".invalid").forEach(x => x.classList.remove("invalid"));

    const levels = [...$("f-levels").querySelectorAll("input:checked")].map(i => i.value);
    const id = slug(F.id.value);
    F.id.value = id;
    const missing = [];
    for (const [k, el] of Object.entries({ title: F.title, id: F.id, subject: F.subject, topic: F.topic, author: F.author, date: F.date, intro: F.intro })) {
      if (!el.value.trim()) { el.classList.add("invalid"); missing.push(k); }
    }
    if (!entry) { $("entry-path").classList.add("invalid"); missing.push("file"); }
    if (!levels.length) missing.push("level");
    if (missing.length) { err.textContent = "Please complete: " + missing.join(", "); return; }
    if (!editing && items.some(i => i.id === id)) { F.id.classList.add("invalid"); err.textContent = "That ID is already used — please change it."; return; }

    $("ed-save").disabled = true;
    try {
      const metaDir = await dirAt(root, "metadata");
      const prevDir = await dirAt(root, "metadata/previews", true);

      let preview = editing?.preview || "";
      if (image && image.blob) {
        const name = `${id}.${IMG_TYPES[image.blob.type]}`;
        if (preview && preview !== `metadata/previews/${name}`) await removeIfExists(prevDir, preview.split("/").pop());
        await writeFile(prevDir, name, image.blob);
        preview = `metadata/previews/${name}`;
      } else if (!image && preview) {
        await removeIfExists(prevDir, preview.split("/").pop());
        preview = "";
      }

      // Keep interactives tidy: file anything not yet in a subject folder under interactives/<Subject>/<KS>/.
      const home = homeFolder(F.subject.value, levels);
      const subjectDir = home.split("/").slice(0, 2).join("/") + "/";
      const segs = entry.path.startsWith("interactives/") ? entry.path.slice(13).split("/") : [];
      if (segs.length && segs.length <= 2 && !entry.path.startsWith(subjectDir) &&
          confirm(`Move this interactive into “${home}/” to keep the interactives folder organised?`)) {
        if (segs.length === 1) entry.path = await moveEntry(entry.path, home);
        else entry.path = (await moveEntry(`interactives/${segs[0]}`, home)) + "/" + segs[1];
        setEntry({ path: entry.path });
      }

      const rec = {
        id,
        title: F.title.value.trim(),
        subject: F.subject.value.trim(),
        topic: F.topic.value.trim(),
        levels: sortLevels(levels),
        tags: F.tags.value.split(",").map(t => t.trim()).filter(Boolean)
          .filter((t, i, all) => all.findIndex(u => u.toLowerCase() === t.toLowerCase()) === i),
        author: F.author.value.trim(),
        dateAdded: F.date.value,
        introduction: F.intro.value.trim(),
        instructions: F.instructions.value.trim(),
        entry: entry.path,
        preview,
      };
      await writeFile(metaDir, `${id}.json`, JSON.stringify(rec, null, 2) + "\n");
      localStorage.setItem("pli-last-author", rec.author);

      items = items.filter(i => i.id !== id).concat(rec);
      await rebuildIndex();
      close();
      await refresh();
      toast(`Saved “${rec.title}” — remember to commit and push.`);
    } catch (ex) {
      err.textContent = "Couldn't save: " + ex.message;
    } finally {
      $("ed-save").disabled = false;
    }
  });

  /* ---- delete ---- */
  async function removeItem(it) {
    if (!it) return;
    if (!confirm(`Remove “${it.title}” from the site?\n\nThis deletes its metadata and preview image. The interactive's own files in “${it.entry}” are left where they are.`)) return;
    try {
      await removeIfExists(await dirAt(root, "metadata"), `${it.id}.json`);
      if (it.preview) await removeIfExists(await dirAt(root, "metadata/previews"), it.preview.split("/").pop());
      items = items.filter(i => i.id !== it.id);
      await rebuildIndex();
      await refresh();
      toast(`Removed “${it.title}”.`);
    } catch (e) { toast(e.message, true); }
  }

  $("add-btn").onclick = () => openEditor(null);
  $("rebuild-btn").onclick = async () => {
    try { items = await readAll(); await rebuildIndex(); await refresh(); toast(`index.json rebuilt (${items.length} interactives).`); }
    catch (e) { toast(e.message, true); }
  };

  /* ---- toast ---- */
  let toastTimer;
  function toast(msg, bad = false) {
    const t = $("toast");
    t.textContent = msg; t.classList.toggle("bad", bad); t.classList.add("show");
    clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), bad ? 5000 : 3200);
  }

  init();
})();
