// The script as src/ holds it, its parts with their names and as one text: the tests cut what they run out of it by the
// comments, which the userscript goes without
import { readFileSync, readdirSync } from 'node:fs';

const src = new URL('../src/', import.meta.url);
export const parts = readdirSync(src).filter((f) => f.endsWith('.js')).sort().map((f) => [f, readFileSync(new URL(f, src), 'utf8')]);
export const source = parts.map(([, text]) => text).join('');
