<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/logo-dark.svg">
  <img src="docs/media/logo.svg" alt="offidia logo: a book with a serif A on its cover" width="260">
</picture>

**A complete note-taking app in a single HTML file.**<br>
Your notes, the viewer and the editor travel together. Open the file in a browser and start writing:
no server, no install, no account.

[![Latest release](https://img.shields.io/github/v/release/cr545l/offidia?label=release&color=2383e2)](https://github.com/cr545l/offidia/releases/latest)
![One file](https://img.shields.io/badge/app-one%20HTML%20file-555)
![Runtime dependencies: 0](https://img.shields.io/badge/runtime%20dependencies-0-2ea44f)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.png">
  <img src="docs/media/hero-light.png" alt="offidia: a page with a cover image, the page tree in the sidebar and an English sample document" width="900">
</picture>

</div>

> [!NOTE]
> The interface comes in English and Korean. It follows your browser's language; to switch, open the
> **⋯** menu and choose **Language**.

## Why offidia

- **One file is the whole app.** `offidia.html` holds the editor and your document. Copy it, mail it,
  keep it on a USB stick or in git. Whoever opens it gets both the notes and the app that edits them.
- **It saves into itself.** In Chrome or Edge, press **✏️ Edit** and pick the same file once.
  From then on every change is written back into the file as you type. Only the document block is
  rewritten; the app code stays byte-for-byte the same.
- **The document is plain JSON.** It sits in a `<script type="application/offidia+json">` block, so a text
  editor, a script or an AI agent can read and change it. An editor that has the file open notices the
  change and reloads it.
- **It works offline.** Writing, search, databases, Mermaid diagrams and TeX math run on built-in code.
  Only things that point at the web, such as embeds or image links, need a connection.

## Feature tour

Every clip below was recorded by driving offidia with [agent-browser](https://github.com/vercel-labs/agent-browser):
the clicks, drags, keystrokes and file uploads are real input sent to the app.

### Write in blocks

Type `/` for the block menu (English names work: `/h2`, `/todo`, `/code`), or use Markdown at the start of
a line: `#`, `-`, `1.`, `[]`, `>`, `>>` (toggle), ` ``` ` and `---`. Inside a line, `**bold**`, `*italic*`,
`~~strike~~`, `` `code` `` and `$$math$$` turn into formatting as you type. Select text to get the
formatting toolbar: bold, italic, underline, strike, code, highlight, link, comment, math and colors.

The top bar shows **● Saved · offidia.html**: the edit has already been written to the file.

![Typing a heading with the slash menu, a bullet with Markdown shortcuts, a to-do, then highlighting text from the toolbar and checking the to-do](docs/media/editing.gif)

### Databases with many views

A database is a set of pages with properties. Show the same rows as a **table, board, list, gallery,
calendar, timeline** (day to year), **chart** (bar, line, donut), **form** or **feed**.

- Properties: text, number, select, multi-select, status, date and date ranges, checkbox, URL, email,
  phone, files, created and edited time, auto ID, **formula**, **relation**, **rollup** and **button**.
- Filters with and/or groups, multi-level sorts, grouping, and per-column totals, averages and counts.
- Sub-items, dependencies on the timeline, row templates, automations, linked views on other pages,
  and CSV import, export and merge.

![Switching the Launch Plan database between table, board, calendar, timeline and chart views](docs/media/db-views.gif)

### Every row is a page

Drag a card to change its status. Open a row in a side peek, a centered window or as a full page,
edit its properties there, and write notes in its body.

![Dragging a card to another column on the board, opening a row in the side peek and changing its status](docs/media/db-board.gif)

### Code, diagrams and math

Syntax-highlighted code, Mermaid flowcharts and sequence diagrams, TeX equations (block and inline), simple
tables, multi-column layouts, toggles and toggle headings, callouts, quotes, buttons, synced blocks, a table of
contents and breadcrumbs. Media blocks cover images, video, audio, files, PDFs, web bookmarks and embeds
(YouTube, Vimeo, Figma, Google Maps, CodePen).

![Scrolling through the Block Gallery page: code, a Mermaid diagram, an equation, a table, columns and a toggle heading being folded](docs/media/blocks.gif)

### Find anything

**Ctrl+P** searches titles, text, comments and database values, and narrows results by scope, location,
type and date. Backlinks, favorites and recently visited pages keep related notes one click away.

![Opening search from the sidebar, typing "launch" and jumping to a matching database row](docs/media/search.gif)

### Make it yours

Covers (colors, gradients, your own images) with adjustable position, emoji or image icons, serif or
monospace fonts, small text, full width, page lock, and light or dark themes (**Ctrl+Shift+L**).

![Adding a gradient cover to a page, then switching the theme to dark from the more menu](docs/media/look.gif)

### Bring your notes in, take them out

**Import** reads Markdown and plain text, Notion export zips, HTML, CSV/TSV, Word (`.docx`),
Evernote (`.enex`) and other offidia documents. In edit mode you can also drop the files on the window.
**From Notion…** in the same dialog skips the export zip: paste the secret of a Notion internal integration
and offidia reads the pages you shared with it straight from the Notion API, including sub-pages, databases with their
property types and relations, and uploaded images and files. The browser talks to Notion directly; there is no server in between.
**Export** writes a page, a page with its sub-pages, or everything as Markdown (databases as CSV),
HTML or PDF, zipped when there is more than one file.

![Importing a Markdown file: headings, to-dos, a code block, a table and a quote become a new page](docs/media/import.gif)

### Let other tools edit the file

Because the document is JSON inside the file, anything that can write a file can update your notes.
Here a small script opens the same `offidia.html` through its own file handle and rewrites only the
document block: first it adds a task, then it marks two tasks done. The open editor checks the file every
second, reloads the change and says **Loaded changes from the file**.
If both sides changed, it asks which version to keep.

![A script adds a "Write the README" task and completes two others by editing the file; the board updates without a page refresh](docs/media/agent.gif)

### And more

- **Comments** on a selection, a block or the whole page, with replies and resolve.
- **Version history**: snapshots are kept while you edit; compare an old version with the current one and restore it.
- **Trash** for deleted pages and their sub-pages, cleaned up after 30 days by default.
- **Templates**: meeting notes, to-do list, journal, project plan, reading list and weekly plan, plus your own pages saved as templates.
- **Mentions**: link pages with `[[` or `@`, insert dates with `@today` or `@tomorrow` and set reminders, add emoji with `:name:`.
- **AI chat** about the current page, plus any pages you add with `@`. It uses your own OpenAI or OpenRouter
  API key; the key and the chat history stay in your browser and are never written into the file.
- **Cloud saving**: connect the document to Dropbox or Google Drive and it is saved there as you type,
  straight from the browser. You register your own Dropbox or Google app once and enter its credentials.
- **Undo and redo**, including imports and version restores.

## Getting started

1. Download `offidia.html` from the [latest release](https://github.com/cr545l/offidia/releases/latest),
   or build it yourself: clone this repository and run `node tools/build.mjs` (Node.js only, no packages).
2. Open it in **Chrome** or **Edge**.
3. Click **✏️ Edit** in the top-right corner and choose the same `offidia.html` file to allow writing to it.
   Your changes are now saved into the file as you type. Next time you open it, the browser only asks to confirm the permission.

Firefox and Safari do not have the File System Access API, so they cannot write back into the file.
Edit as usual and press **Ctrl+S** to download an updated copy; until then, unsaved changes are kept in the browser.

To keep separate notebooks, copy the file. Each copy carries its own document.

> [!TIP]
> **Keeping your notebook in Google Drive?** Drive does not preview HTML files. Install
> [Drive HTML Viewer](https://chromewebstore.google.com/detail/drive-html-viewer/ekibjoidfdomfnaifepmdnjloapjmknl)
> for Chrome and `offidia.html` opens rendered right in Drive, so you can use your notes without downloading the file first.

## Updating

When a newer release is out, a **New version 1.5.0** badge appears in the top bar.
Click it to read the release notes, then press **Update**:

- If the page is connected to its file (Chrome or Edge), offidia downloads the new app, puts your current
  document into it, writes the result back into the same file and reopens it. Only the app part changes;
  your notes come along as they are, including edits that were not saved yet.
- If the page is not connected yet, the browser first asks for write access to the file, the same way
  **✏️ Edit** does.
- In Firefox and Safari, or when the page was opened from a web address, you get a new `offidia.html`
  with your document inside. Replace your old file with it.

offidia asks GitHub for the latest release a few seconds after it opens, at most once every 12 hours,
and remembers the answer, so the badge also shows offline. You can turn this off in the update dialog
(**⋯ › Check for updates**). If the download fails, get `offidia.html` from the releases
page and choose it with **From a downloaded file…**.

## Keyboard shortcuts

Press **Ctrl+Shift+/** in the app for the full list. On a Mac, use ⌘ instead of Ctrl.

| Action | Shortcut |
| --- | --- |
| Search pages | Ctrl+P |
| Back / forward | Ctrl+[ / Ctrl+] |
| Go to the parent page | Ctrl+Shift+U |
| Show or hide the sidebar | Ctrl+\ |
| Light / dark theme | Ctrl+Shift+L |
| Save now | Ctrl+S |
| Version history / save a version now | Ctrl+Alt+H / Ctrl+Alt+S |
| Block menu | `/` |
| Turn into text, heading 1–3, to-do, bullet, numbered, toggle, code | Ctrl+Shift+0…8 (or Ctrl+Alt+0…8) |
| Indent / outdent | Tab / Shift+Tab |
| Move block up / down | Ctrl+Shift+↑ / ↓ |
| Duplicate block | Ctrl+D |
| Check a to-do, open or close a toggle | Ctrl+Enter |
| Comment | Ctrl+Shift+M |
| Bold, italic, underline, code, link | Ctrl+B, I, U, E, K |
| Strikethrough / highlight | Ctrl+Shift+S / Ctrl+Shift+H |
| Inline math | Ctrl+Shift+E |
| Undo / redo | Ctrl+Z / Ctrl+Shift+Z |

## For scripts and AI agents

### The document block

```html
<script type="application/offidia+json" id="offidia-doc">
{"format":"offidia/notes","version":1,"docId":"…","title":"…","home":"p-home","pages":[…],"assets":{…}}
</script>
```

- Every `<` inside the JSON is written as `\u003c`, so the block can never close itself early.
- A page is `{ "id", "title", "icon", "parent", "blocks": [...] }`. A database is a page with a `db` field
  (`{ "props", "views" }`); its child pages are the rows, with their values in `props`.
- Blocks look like `{ "type": "p", "html": "…" }`, `{ "type": "code", "text": "…", "lang": "js" }` or
  `{ "type": "equation", "tex": "…" }`. Nesting uses `indent`.
- The comment at the top of `offidia.html` documents every field: blocks, mentions, dates, comments,
  databases, trash, templates and history.

### `window.offidia`

```js
offidia.version            // '1.4.41': major.minor.revision
offidia.doc()              // a deep copy of the document
offidia.loadDoc(json)      // replace the whole document (can be undone)
offidia.setMode('edit')    // or 'view'
offidia.status()           // { mode, connected, file, dirty, conflict, error, … }
offidia.flush()            // write pending changes to the file now
offidia.exportFiles({ format: 'md', scope: 'all' })   // [{ name, data }] without downloading
offidia.importFiles(files) // import File objects, like the Import dialog
// also: serialize(), docText(), export(), zip(), isTrashed(), livePages(), trash.*, templates.*, history.*
```

## Development

`offidia.html` is a build output and is not committed. Edit the files in `src/` and rebuild.

```text
src/
  index.html    page skeleton with build markers
  doc.json      starter document
  css/*.css     styles, in the order listed in css/order.txt
  js/*.js       scripts, in the order listed in js/order.txt (joined into one scope, no modules)
tools/
  build.mjs     src/ → offidia.html
  split.mjs     offidia.html → src/ (for changes that arrive as a single file)
  test.mjs      runs tests/*.test.js in headless Chromium
  icons.mjs     regenerates the bundled Lucide icon subset
  release.mjs   publishes a GitHub release (the Publish command)
  release-notes.mjs  release notes: from commit subjects, or written by OpenAI in GitHub Actions
```

```bash
node tools/build.mjs              # build offidia.html from src/
node tools/build.mjs --check      # exit 1 if offidia.html does not match src/
node tools/build.mjs --keep-doc   # rebuild the app but keep the document already in offidia.html
node tools/build.mjs --reset-doc  # rebuild with the starter document from src/doc.json
```

The build uses only Node built-ins. The tests need `playwright-core`, installed outside the repository:

```bash
mkdir ~/offidia-pw && cd ~/offidia-pw && npm init -y && npm i playwright-core
npx playwright-core install chromium
NODE_PATH=~/offidia-pw/node_modules node tools/test.mjs   # run from the repository root
```

### Releasing

Commit your changes, then run the **Publish** command (or `node tools/release.mjs`; add `--dry-run` to see what it
would do without uploading anything). There is no version to bump by hand.

**Versions** are `major.minor.revision`. `src/js/core-base.js` only holds the template `'1.4.x'`, and every build
fills in `x` with the number of commits reachable from `HEAD` (`git rev-list --count HEAD`), so each new commit
gives a higher version. Change the major or minor number in the template only for a big change.
Publish stops if the latest release on GitHub is newer than `HEAD`, if that release is not an ancestor of `HEAD`
(it was published from another branch), or if `HEAD` has already been released.

Publish needs a clean `src/` and `tools/` and a logged-in [GitHub CLI](https://cli.github.com) (`gh auth login`). It:

- builds `offidia.html` with the starter document, without touching the one in the repository root;
- makes a release commit that is `HEAD` plus that `offidia.html`, outside every branch, and tags it `v<version>`;
- pushes the tag and runs `gh release create`, attaching the same file and a first draft of the notes made from commit subjects.

The tag has to contain the file because the app downloads updates from
`raw.githubusercontent.com/cr545l/offidia/v<version>/offidia.html`. Release attachments cannot be read
from a web page: their download host sends no CORS headers. If a run stops halfway, run it again: it picks up
where it left off.

**Release notes** are rewritten in English by the
[Release notes](.github/workflows/release-notes.yml) workflow, which runs when a release is published.
It sends the commit messages since the previous release, the list of changed files and the new English UI strings
(no source code) to OpenAI and replaces the release body with the result, using only `###` headings and `-` bullets
so the app's update dialog can show them.

- The API key is the repository secret `OPEN_AI_API_KEY` (Settings › Secrets and variables › Actions).
- Set the repository variable `OPENAI_MODEL` to choose a model; the default is in `tools/release-notes.mjs`.
- To rewrite the notes of an existing release, run the workflow by hand with its tag (the workflow has to be on the default branch for that).
- To try it locally: `OPENAI_API_KEY=… node tools/release-notes.mjs v1.4.41 --ai` (add `--update` to edit the release, `--show-input` to see what would be sent).

## Support

If offidia is useful to you, you can buy me a coffee. It helps me keep improving it.

<a href="https://buymeacoffee.com/cr545l7"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy Me a Coffee" height="50"></a>
