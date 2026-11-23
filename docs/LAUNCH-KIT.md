# Launch kit

This file breaks the launch kit into independent steps. Each step can run in a
new chat with a fresh context window. Open the step, read the inputs, produce
the outputs, and check the done-when line before moving on.

Repo: `~/learning/essay-guard`
Live site: `https://plainfork.com`
API: `https://api.plainfork.com`

## Dependencies

```
Step 1  Brand and design assets        (owner: design)
   |
   +--> Step 2  Site metadata and OG tags
   +--> Step 3  Crawl assets: sitemap, robots, favicon, llms.txt
   +--> Step 5  Directory listing pack
   |
Step 4  Visual review of live pages    (after 2 and 3)
Step 6  Analytics and UTM plan         (independent)
Step 7  Launch post pack               (after 1 and 3)
Step 8  Measurement checklist          (independent)
Step 9  Directory submissions          (after 3 and 5; needs accounts)
```

Steps 2, 3, and 6 are code and ship from this repo. Steps 1, 7, and the
visual parts of 4 belong to design. Steps 5, 9, and accounts need the owner.

## Step 1. Brand and design assets

Owner: design. The agent builds the files to the owner's brief; only the owner
can approve the look.

Brand: PlainFork, a tool that simplifies language. Off-white paper, off-black
ink, one hand-drawn fork. The guide is `brand/README.md`.

Outputs, saved in `brand/`:

| File | Size and format | Use |
|---|---|---|
| `logo.svg` | vector, transparent | site header, docs, light background |
| `logo-paper.svg` | vector, transparent | dark background |
| `logo-mark.svg` | vector, square | app icon source, light background |
| `logo-mark-paper.svg` | vector, square | dark background |
| `logo-1024.png` | 1024x1024, transparent | directory icons, social avatar |
| `favicon.svg` | vector, square | browser tab, follows dark mode |
| `favicon-32.png` | 32x32 | browser tab fallback |
| `favicon-180.png` | 180x180 | iOS home screen |
| `favicon-512.png` | 512x512 | PWA and directories |
| `og-image.png` | 1200x630, text at least 24px | link previews |
| `x-banner.png` | 1500x500 | X profile banner |
| `screenshot-demo.png` | 1200x800, 2x if possible | directory listings |
| `screenshot-docs.png` | 1200x800 | directory listings |

Rules: two colors only (#F7F3EA paper, #1B1916 ink), legible at 32 pixels, no
fine detail, light and dark versions of the mark. Rebuild with
`python3 brand/build.py`. Keep source design files (`.ai`, `.psd`, `.fig`)
out of git.

Done when: every file above exists in `brand/`, the 32px favicon reads at actual
size, and the owner has approved the look. The two screenshots wait for the site
to be restyled to the brand.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 1, in `~/learning/essay-guard`. The design
> assets are in `brand/`. Review them against the spec and flag anything
> missing or unusable at small sizes.

## Step 2. Site metadata and Open Graph tags

Owner: agent. Depends on Step 1 for `og-image.png`.

Outputs: per-page title and description, canonical URLs, Open Graph and
Twitter card tags, JSON-LD for the organization and the software application,
and a shared preview helper in `lib/site.js`.

Pages: `/`, `/docs`, `/demo`, `/pricing`, `/status`, `/privacy`, `/terms`,
`/connect`, `/signup`.

Done when: `curl -s` on each page shows a unique title, a description, an
`og:image` pointing at a live PNG, and a canonical URL. Tests cover the tags.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 2, in `~/learning/essay-guard`. Add metadata
> to every page in `lib/site.js`, wire `og-image.png` from `brand/`, add tests,
> deploy with `npm run deploy`, and verify each page with curl.

## Step 3. Crawl assets

Owner: agent. Depends on Step 1 for the favicon files.

Outputs: `sitemap.xml` generated from the route list, `robots.txt` with a
sitemap line, favicon routes serving the `brand/` PNGs, an SVG favicon, and
`llms.txt` pointing at the docs and the MCP endpoint.

Done when: `curl https://plainfork.com/sitemap.xml` lists every public page,
`robots.txt` references it, and favicons return 200 with the right content
type.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 3, in `~/learning/essay-guard`. Add sitemap,
> robots, favicon routes, and llms.txt to the Worker, deploy, and verify with
> curl.

## Step 4. Visual review of live pages

Owner: design. Depends on Steps 2 and 3.

Review the live pages at 1440px and 390px, check contrast, type scale, spacing,
favicon and OG previews (use a preview debugger or a Slack/Twitter DM), and
list fixes. No code in this step.

Done when: a written list of visual defects exists, each with a page and a
screenshot.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 4, in `~/learning/essay-guard`. Review
> `https://plainfork.com` at desktop and phone widths, check previews, and
> write the defect list.

## Step 5. Directory listing pack

Owner: agent drafts, owner reviews. Depends on Step 1 for icons.

Outputs: `docs/DIRECTORIES.md` with, for each directory, the exact fields,
character limits, required assets, and submission URL. One tagline (under 60
characters), one 50-word description, one 200-word description, categories,
pricing text, install text, and the connector URL.

Targets: mcp.so, Glama, PulseMCP, Smithery, awesome-mcp-servers, Claude
connector directory, ChatGPT connector directory, Product Hunt.

Done when: each target has a copy-paste block and a list of required assets
that all exist.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 5, in `~/learning/essay-guard`. Draft
> `docs/DIRECTORIES.md` with one copy-paste block per directory, then list any
> missing assets.

## Step 6. Analytics and UTM plan

Owner: agent, plus one owner action for the analytics token.

Outputs: Cloudflare Web Analytics snippet on every page, a UTM link builder
for each placement, and a short table mapping placement to UTM values.

Done when: the dashboard shows page views and the UTM table exists in
`docs/DIRECTORIES.md`.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 6, in `~/learning/essay-guard`. Add
> Cloudflare Web Analytics with the token from `.env`, build UTM links for each
> placement, deploy, and confirm page views arrive.

## Step 7. Launch post pack

Owner: design copy with owner voice. Depends on Steps 1 and 3.

Outputs: `docs/POSTS.md` with drafts for Show HN, one subreddit, X, LinkedIn,
and Product Hunt. Each draft names the image or card that goes with it, uses
one UTM link, and ends with the signup URL.

Done when: five drafts exist, each with an asset name and a UTM link.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 7, in `~/learning/essay-guard`. Draft
> `docs/POSTS.md` with five posts, each tied to a design asset and a UTM link.

## Step 8. Measurement checklist

Owner: agent.

Outputs: a weekly review file with the queries to run against D1 and the
numbers to record: keys minted, keys with at least one call, calls per day,
429 rate, paid conversions, and status-page incidents.

Done when: `docs/METRICS.md` lists each number, the SQL or command, and the
target.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 8, in `~/learning/essay-guard`. Write
> `docs/METRICS.md` with the weekly numbers, the SQL, and the targets.

## Step 9. Submissions

Owner: owner accounts.

Outputs: submissions to the directories in Step 5, the pull request to
awesome-mcp-servers, and the posts from Step 7. Track each in a single table
with date, URL, and status.

Done when: every target has a submitted or posted status.

New chat prompt:

> Read `docs/LAUNCH-KIT.md`, Step 9, in `~/learning/essay-guard`. Open
> `docs/DIRECTORIES.md`, submit each ready listing, and update the tracking
> table.

## Tracking

Keep one table in `docs/DIRECTORIES.md`:

| Target | Status | Date | URL | UTM |
|---|---|---|---|---|
| mcp.so | pending | | | |
| Glama | pending | | | |
| PulseMCP | pending | | | |
| Smithery | pending | | | |
| awesome-mcp-servers | pending | | | |
| Claude connectors | pending | | | |
| ChatGPT connectors | pending | | | |
| Product Hunt | pending | | | |
| Show HN | pending | | | |
| Reddit | pending | | | |
