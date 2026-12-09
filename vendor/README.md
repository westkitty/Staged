# Vendored runtime

`three.module.js` is Three.js **0.160.0**, copied unmodified from the
[`three`](https://www.npmjs.com/package/three) npm package so the published
instrument has no CDN or build-time dependency.

- Source: <https://github.com/mrdoob/three.js>
- License: MIT (see `THREE-LICENSE.txt`)
- Browser resolution: the `three` import map entry in `index.html`.

The headless test suite intentionally resolves `three` to `tests/stub/three.mjs`
instead, so the deterministic system tests do not require a GPU.
