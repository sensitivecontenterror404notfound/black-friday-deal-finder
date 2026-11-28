// Hand-in program for the Friday Verdict deal finder (Node 22, standard
// library only). It copies the finished site in app/ and the screenshots
// in screenshots/ from beside this file into the output directory, then
// writes output/dossier.json with the vendored make.fun dossier builder.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The build is fully deterministic: it reads files in a fixed order,
// writes no timestamps and makes no network calls, so running it twice
// into two directories gives byte-identical trees.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-frontend.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'app'), join(out, 'app'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), {
    recursive: true,
  });
}

// The caps are the scorer's own: only text_max_bytes shapes the bytes
// written; the others refuse an entry the scorer would refuse (more than
// 4 screenshots or one over 256 KiB; more than 993 entries or 16 MiB in
// app/).
writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    app_max_files: 993,
    app_max_bytes: 16777216,
  }),
);
