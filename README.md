# Perse Learning Interactives

A static website (no server needed, works on GitHub Pages) for sharing learning interactives made by Perse teachers.

## How the site is organised

```
index.html            Home: latest interactives + subject tiles
subject.html          ?subject=maths  – all interactives for one subject
interactive.html      ?id=unit-circle – info page with "Open interactive" button
configure/            Editor for adding/editing interactives (Edge or Chrome)
interactives/         The interactives, grouped as <Subject>/<KS>/ e.g. interactives/Economics/KS5/
                        each one a single .html file, or a folder
metadata/
  index.json          Everything the site reads (rebuilt automatically by /configure)
  <id>.json           One metadata file per interactive (the source of truth)
  previews/<id>.png   Preview images
assets/               Site CSS, JS and the Perse crest
```

## Adding a new interactive

1. Copy the interactive into `interactives/<Subject>/<KS>/` — either `my-thing.html` or a folder `my-thing/`
   containing `index.html` plus any CSS, JS or images it needs (use relative paths inside it).
   Key-stage folders: `KS2`, `KS3`, `KS4` (GCSE/IGCSE), `KS5` (A Level/IB). An interactive spanning several levels goes
   in the folder for its lowest level. Create subject and key-stage folders only as they're needed. (If you drop it
   straight into `interactives/`, `/configure` offers to move it into the right folder when you save.)
2. Run the site locally (see below) and open **http://localhost:8000/configure/** in Edge or Chrome.
3. Click **Connect site folder** and choose the repository folder (the one containing `metadata` and `interactives`).
   The browser remembers it, so next time it's one click.
4. The new interactive appears under *"Found in interactives/ but not yet on the site"* — click **Add to site**
   (or use **+ Add interactive** and browse to a file or folder; anything outside the repository is copied in for you).
5. Fill in the details, paste a screenshot as the preview (Win+Shift+S, then Ctrl+V) and **Save**.
6. Commit and push. GitHub Pages updates the live site.

`/configure` only writes to your local folder — it doesn't need to be secured because it can't change the live site.

## Running locally

The pages load `metadata/index.json` with `fetch`, so they need a web server rather than double-clicking the file:

```
python -m http.server 8000
```

then open http://localhost:8000.

## Metadata format

```json
{
  "id": "unit-circle",
  "title": "Unit Circle Explorer",
  "subject": "Maths",
  "topic": "Trigonometry",
  "levels": ["GCSE", "A Level"],
  "tags": ["Sine", "Cosine"],
  "author": "Paul Baker",
  "dateAdded": "2026-10-21",
  "introduction": "Plain text. A blank line starts a new paragraph.",
  "instructions": "Optional plain text, one step per line.",
  "entry": "interactives/Maths/KS4/unit-circle.html",
  "preview": "metadata/previews/unit-circle.png"
}
```

If you edit these files by hand, use **Rebuild index** in `/configure` afterwards. The list of levels offered is in
`assets/js/common.js` (`LEVEL_ORDER`).

## Publishing with GitHub Pages

Repository → Settings → Pages → *Deploy from a branch* → `main` / `(root)`.
