# Deploying SignalML to Production (One9x Pages)

SignalML builds to a pure static bundle in `out/` (139+ prerendered HTML pages + `/data/*.json` + `/data/dataset-open.zip`), requiring zero backend runtime or database.

## Option 1: One9x CLI (Direct from Windows PowerShell)

1. Install the standalone `one9x` CLI binary:
   ```powershell
   irm https://get.one9x.com/install.ps1 | iex
   ```
2. Sign in once:
   ```powershell
   one9x login
   ```
3. Build the production static export (set your real domain for `sitemap.xml` / `robots.txt`):
   ```powershell
   $env:NEXT_PUBLIC_SITE_URL="https://signalml.one9x.app"
   npm.cmd run build
   ```
4. Prune Next.js RSC `.txt` segment files (preserving `robots.txt` and keeping total files ~182, well under One9x's 500-file free-plan limit), then release and deploy atomically:
   ```powershell
   Remove-Item -Force "out\_headers" -ErrorAction SilentlyContinue
   Get-ChildItem "out" -Recurse -File -Filter "*.txt" | Where-Object { $_.Name -ne "robots.txt" } | Remove-Item -Force
   one9x pages release ./out --site signalml --error 404:/404.html --tag v1.0.0 --deploy
   ```

## Option 2: One9x Web Dashboard (Zero CLI)

Build locally with `npm.cmd run build`, then drag and drop the `out/` folder directly into the One9x Pages dashboard.

## Option 3: GitHub Actions CI (`ubuntu-latest`)

1. Create a deploy token:
   ```powershell
   one9x tokens create "github actions"
   ```
2. Save it in your GitHub repository under **Settings → Secrets and variables → Actions**:
   - Secret: `ONE9X_TOKEN` (`one9x_tok_...`)
   - Variable: `ONE9X_SITE` (e.g. `signalml`)
   - Variable: `NEXT_PUBLIC_SITE_URL` (e.g. `https://your-domain.com`)
3. Push to `main`. The included workflow `.github/workflows/deploy-one9x.yml` builds `out/` and deploys via `one9x/pages-deploy@v1` on `ubuntu-latest`.

> **Note on Response Headers:** One9x Pages manages content-addressed immutable edge caching automatically and does **not** process `_headers` files. Referrer policy is additionally declared via `<meta name="referrer" content="strict-origin-when-cross-origin" />` inside `src/app/layout.tsx`. `public/_headers` and `vercel.json` are included strictly for portability if you mirror to Cloudflare Pages, Netlify, or Vercel.

## Refreshing Live Dataset Before Future Deploys

```powershell
pip install -r pipeline/requirements.txt
$env:GEMINI_API_KEY="your-key"
$env:YOUTUBE_API_KEY="your-key" # optional; falls back to public oEmbed
python -m pipeline.run_pipeline --stages ingest,filter,classify,export
npm.cmd run build
one9x pages release ./out --site signalml --deploy
```
