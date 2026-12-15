# anystamp.org

The website of [anystamp](https://github.com/sellatapp/anystamp): its verifier
for RFC 3161 time-stamps and OpenTimestamps proofs, running in the browser.

The visitor's file is read and hashed on their own device; it is never
uploaded. The page has no server side, no cookies and no analytics.

## How the page is made

- **anystamp's code comes from npm, unchanged.** `package.json` pins one
  version and `package-lock.json` its integrity hash. The build copies the
  package's `src/` into the page, without the command line, and the page
  states the version and integrity it runs. A test checks that every copied
  file equals the installed package's.
- **Roots.** A browser gives pages no root store, so the build bundles the one
  the command line uses: Mozilla's, as the Node.js that builds the page ships
  it. Reports name it as their source. Visitors can add a root of their own.
- **EU trusted lists.** The snapshot inside the npm package, as information
  only, as in the command line.
- **Network.** A Content Security Policy allows the page to load only its own
  files and to connect only to mempool.space and blockstream.info, for the
  Bitcoin block headers that OpenTimestamps proofs need. Visitors can turn
  that off; RFC 3161 checks never use the network.

| Path | What it is |
| --- | --- |
| `site/` | the page: `index.html`, `style.css`, `app.mjs` (the interface) and `check.mjs` (the verification, testable in Node.js) |
| `scripts/build.mjs` | builds `dist/` from `site/` and the npm package |
| `scripts/serve.mjs` | serves `dist/` locally |
| `test/` | tests of the verification and of the build, on real fixtures |

## Working on it

Node.js 22 or later.

```console
$ npm ci
$ npm test           # builds dist/ and tests it
$ npm run serve      # http://localhost:8080 (PORT=… to change)
```

To move to a new anystamp release: `npm install anystamp@<version>
--save-exact`, run the tests, and note it in the CHANGELOG.

## Publishing

Every push to `main` runs `.github/workflows/deploy.yml`: it builds, runs the
tests, and publishes `dist/` with GitHub Pages. Pull requests are built and
tested, not published.

The repository's Pages settings use "GitHub Actions" as the source and
`anystamp.org` as the custom domain, with HTTPS enforced.

## How this project is built

This website is developed with the help of AI coding assistants. Every change
is reviewed and tested by a human maintainer before it is published.

## Licence

MIT, like anystamp. See [LICENSE](LICENSE).

---

Website by [Sellat Research](https://sellat.app/en/research).
