# bilalghalib.com

A small static site. No build step.

- `index.html` – home. `tools/` (Apps), `projects/` (Past projects), `papers/`, `now/` (What's new), `about/`
- `museum/` – sends old links to `projects/`
- `assets/site.css`, `assets/site.js` – the one stylesheet and script for every page (the email address is assembled in the browser so scrapers can't harvest it)
- The header and footer are the same markup in every page. When you change a link in one, change it in all of them.
- The stylesheet and script links end in `?v=2`. When you change either file, raise that number in every page, or people who came before will see the old look.
- `img/apps/` – each app in use, 1200 by 800, one colour per app so they are easy to tell apart
- "Let's stay in touch" (home and What's new) saves to the list behind versed.page/api/keep-in-touch. Each of its three choices has a sentence that must match the one in versed-app word for word.
- `robots.txt` – lets search engines in, keeps AI crawlers and SEO scrapers out; an AI fetching for a visitor may read only `llms.txt`
- `songs/` – the songs page; films, MP3s and stills are in `songs/media/` (a comment in the page says how to add one)
- `llms.txt` – the profile an AI reads when a visitor uses "What could we make together?"

Edit `index.html` on GitHub and push to `main`; the server pulls the latest version.
The old WordPress (testimonials, talks, portfolio, blog) lives at blog.bilalghalib.com.
