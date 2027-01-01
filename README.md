# bilalghalib.com

A small static site. No build step.

## What the site is for

Decided in January 2027, so that anyone working on the site, person or AI, starts from the same place.

- The first screen invites the visitor. It keeps Bilal's sentence and photo, and its two buttons lead to the check-in and to Come Alive.
- Come Alive is the front door, in three sizes: on your own (the free check-in), with Bilal (one hour), around a table (six people). The prices on `come-alive/`, the home page and `llms.txt` are test prices and must say the same thing in all three places.
- People and teaching come before the apps on the home page. Please keep that order.
- `work/` is the page to send to a school, a programme or an employer. It is the human version of `llms.txt`, so when one changes, change the other.
- The check-in line on `come-alive/` is seasonal. Reword it when the New Year's check-in closes.
- Keep the look: the portrait, Alegreya, the one red, the Arabic signature. New pages use the styles that are already in `assets/site.css`.

## How it is put together

- `index.html` – home. `come-alive/` (coaching), `work/` (Work with me), `tools/` (Apps), `projects/` (Past projects), `papers/`, `now/` (What's new), `about/`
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
