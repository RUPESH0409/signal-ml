# SignalML

A fast, account-free video and course discovery platform for **Data Science and Artificial Intelligence** — inspired by Andrej Karpathy's HackerTube and organized into structured curriculum tracks.

**Live Site:** https://signalml.one9x.app

---

## Why SignalML?

Most learning platforms push clickbait thumbnails, engagement bait, or require accounts. SignalML focuses strictly on high-signal, ordered lectures, free textbooks, and seminal papers:

- **Zero accounts, zero tracking:** All progress, bookmarks, notes, and saved notebook cells stay in your browser (`localStorage`) with one-click JSON export/import.
- **Anti-clickbait thumbnails:** Defaults to YouTube's auto-generated middle frame (`2.jpg`) instead of creator thumbnails (optional comparison toggle in Settings).
- **Privacy playback:** Uses `https://www.youtube-nocookie.com/embed/...`.
- **Practice right beside the lecture:** Press `c` on any video or course page to open a split-screen **Python notebook** powered by Pyodide (`numpy`, `pandas`, `matplotlib`, `scikit-learn`) — instant, zero sign-in — with `.ipynb` export.

---

## What's Inside

- **6 Curriculum Tracks & 67 Subtopics:**
  1. **Data Science Foundations** — 3Blue1Brown *Essence of Linear Algebra* (16) · CampusX *100 Days of Python* (40)
  2. **Supervised & Unsupervised ML** — Andrew Ng *ML Specialization* (41) · CampusX *100 Days of ML* (100)
  3. **Deep Learning & PyTorch** — 3Blue1Brown *Neural Networks & Transformers* (10) · CampusX *100 Days of DL* (84) · CampusX *PyTorch* (14) · Patrick Loeber *PyTorch* (22)
  4. **RL & Deep RL** — David Silver *Intro to RL* (10) · UC Berkeley *CS285 Deep RL* (98)
  5. **LLMs & Transformers** — Andrej Karpathy *Neural Networks: Zero to Hero* (10)
  6. **Agentic AI & Systems** — CampusX *LangChain* (21) · CampusX *LangGraph* (28)
- **494 verified lectures** across **13 complete official playlists**
- **32 free open-source textbooks** and **74 verified arXiv papers** in `/library`
- **Open dataset** on `/data` (ToS-safe bundle with `video_id` + community metadata + `DATA.md` — no raw YouTube descriptions, view counts, or subscriber counts)

---

## Run Locally

Requires **Node.js 20+** (and optionally Python 3.11+ if running the curation pipeline).

```bash
git clone https://github.com/RUPESH0409/signal-ml.git
cd signal-ml
npm install
npm run dev
```

Open `http://localhost:3000`.

### Build & Checks

```bash
npm run lint
npm run build

# Optional: Python pipeline tests
python -m pytest pipeline/tests
```

---

## Project Layout

```text
src/
  app/          # Next.js App Router pages (/, /roadmap, /library, /course/[id], /watch, /data)
  components/   # UI components, TopNav, VideoCard, NotebookWorkbench (CodeMirror 6)
  lib/          # Types, localStorage state, ranking, fuzzy search, Jupyter parser
public/
  data/         # Static JSON catalog, courses, tracks, books, papers, starter notebooks
  pyodide-worker.js
pipeline/       # Offline Python curation & export pipeline (--demo-seed works with zero API keys)
notebooks/      # Starter .ipynb practice notebooks
```

---

## Keyboard Shortcuts

| Key | Action |
|---|---|
| `/` | Focus search |
| `j` / `k` | Move through video cards |
| `Enter` | Open focused video |
| `b` | Toggle bookmark |
| `m` | Toggle watched |
| `f` | Switch to **For You** feed |
| `r` | Open **Roadmap** |
| `c` | Toggle split-screen **Practice Workbench** |
| `Shift+Enter` | Run active notebook cell |
| `?` | Show all shortcuts |

---

## Contributing

Contributions are welcome — especially for first-time contributors! Look for issues labeled [`good first issue`](https://github.com/RUPESH0409/signal-ml/labels/good%20first%20issue).

1. Fork this repo and create a branch (`git checkout -b fix/my-change`)
2. Run `npm run lint` and `npm run build` to verify your changes
3. Open a Pull Request (screenshots help a lot for UI fixes!)

---

## Notes on API Keys

You do **not** need any API keys to run or use SignalML.
- The live site runs purely on static JSON + browser `localStorage` + client-side Pyodide.
- No API keys or secrets are stored in this repository.

## License

MIT — referenced videos, books, and papers remain the property of their respective creators, authors, and publishers.
