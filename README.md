# bilalghalib.com

One static page. No build step.

- `index.html` – the page (email is assembled in the browser so scrapers can't harvest it)
- `bilal.jpg` – portrait
- `robots.txt` – lets search engines in, keeps AI crawlers and SEO scrapers out; an AI fetching for a visitor may read only `llms.txt`
- `songs/` – the songs page; films, MP3s and stills are in `songs/media/` (a comment in the page says how to add one)
- `llms.txt` – the profile an AI reads when a visitor uses "What could we make together?"

Edit `index.html` on GitHub and push to `main`; the server pulls the latest version.
The old WordPress (testimonials, talks, portfolio, blog) lives at blog.bilalghalib.com.
