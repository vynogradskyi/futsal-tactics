# Bundled font for GIF captions

Inter, Bold (700), two subsets as woff2 (Latin 24 KB, Cyrillic 8 KB; no Latin Extended, see `sdlc/rules.md`).
Source: the `@fontsource/inter` 5.3.2 npm package (files `inter-latin-700-normal.woff2`, `inter-cyrillic-700-normal.woff2`),
copied as they are; the package itself is not a dependency. Unicode ranges are those of the package (`unicode.json`).
Licence: SIL Open Font License 1.1, Copyright 2016 The Inter Project Authors (https://github.com/rsms/inter); full text in `OFL-Inter.txt`.
The fonts are loaded from this origin only (`src/gif/fonts.ts`), precached by the service worker, never fetched from a third party.
