// Finds names that are used in src/pet/*.js but defined nowhere (tsc skips .js files). Run after editing xiaohei.js: node scripts/check-names.mjs
// A `//` comment put in the middle of one of its long lines once swallowed a function, and she could not be dragged any more.
import ts from 'typescript';
import { readdirSync } from 'node:fs';
const dir = new URL('../src/pet/', import.meta.url).pathname;
const files = readdirSync(dir).filter((f) => f.endsWith('.js')).map((f) => dir + f);
const program = ts.createProgram(files, { allowJs: true, checkJs: true, noEmit: true, target: 99, module: 99, lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'], strict: false });
const bad = ts.getPreEmitDiagnostics(program).filter((d) => [2304, 2552, 2448, 2451, 18004].includes(d.code));
for (const d of bad) console.log(`${d.file.fileName}:${d.file.getLineAndCharacterOfPosition(d.start).line + 1} ${ts.flattenDiagnosticMessageText(d.messageText, ' ')}`);
console.log(bad.length ? `${bad.length} missing` : 'names ok');
process.exit(bad.length ? 1 : 0);
