# Context360 site

The landing page for Context360. Plain HTML, CSS and JavaScript: no build step, and nothing loaded from other sites.

- `index.html` holds the words.
- `install.html` shows how to install the app, what the security warnings mean and how to sign in.
- `style.css` holds the look.
- `flow.js` runs the interactive data flow and the picture viewer. The stops are in `NODES` and the steps in `FLOWS`.

Open `index.html` in a browser, or run `python3 -m http.server` here and go to http://localhost:8000.

To host it, serve this folder as it is.

The pictures show the real app with a made-up shop and an example answer. The typeface is Geist; its licence is in `geist-license.txt`.
