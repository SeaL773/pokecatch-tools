#!/usr/bin/env node
// Builds the userscript from src/: its parts one after the other, in the order of their names, less their comments. They
// share one scope (the function 000-boot.js opens and 999-end.js closes), so a part may use what any other declares;
// what runs at load runs in this order.
//
//   node build.mjs           writes pokecatch-catch-compass.user.js
//   node build.mjs --check   writes nothing; exits 1 when it is not what src/ builds, or its @builds line is wrong
//   node build.mjs --version 6.13.1 [--build 34d9d7d808]
//                            a release: puts the version, and the game build it is verified on, into 000-boot.js with
//                            the @builds line they call for, then writes the userscript
//
// The @builds line holds the lowest version whose code is this one's, then the game builds that code is verified on: a
// copy installed since that version runs on them without an update (000-boot.js). A release that changes nothing but the
// build takes over the line of the release before it (its tag) and adds its build; any other change starts it afresh.
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => new URL(p, import.meta.url);
const NAME = 'pokecatch-catch-compass.user.js', BOOT = 'src/000-boot.js';
// Comments with lines of their own, over a fifth of src/, stay there: the larger the script, the later a manager starts
// it, and it has to be there before the game's own. A block of them that names a licence, a copyright or an address goes
// along whole, and so does what stands at the start of a line, before the code.
const COMMENTS = /(?:^ +\/\/(?: .*)?\n)+/gm, NOTICE = /licen[sc]e|copyright|©|https?:/i;
const assemble = () => readdirSync(at('src/')).filter((f) => f.endsWith('.js')).sort().map((f) => readFileSync(at(`src/${f}`), 'utf8')).join('')
  .replace(COMMENTS, (block) => (NOTICE.test(block) ? block : ''));
const fail = (why) => { console.error(why); process.exit(1); };
const option = (name) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? null : process.argv[i + 1] ?? ''; };

// The lines a release for another game build changes, each with the part it changes
const LINES = {
  version: /^(\/\/ @version +)(\S+)$/m, builds: /^(\/\/ @builds +)(.+)$/m, bundles: /^(\/\/ @bundles +)(.+)$/m,
  BUILD: /^( {2}const BUILD = ')([0-9a-f]+)(?=';$)/m, VERSION: /^( {2}const VERSION = ')([\d.]+)(?=';$)/m,
};
const read = (text, line) => LINES[line].exec(text)?.[2] ?? fail(`${BOOT} has no ${line} line`);
const write = (text, line, value) => text.replace(LINES[line], (_, before) => before + value);
const code = (text) => Object.values(LINES).reduce((s, line) => s.replace(line, ''), text);
const git = (...args) => { try { return execFileSync('git', args, { cwd: fileURLToPath(at('.')), encoding: 'utf8', maxBuffer: 64 << 20, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return null; } };
// The userscript as released in a version, or null without its tag here
const released = (version) => git('show', `v${version}:${NAME}`);
const VER = /^\d+(\.\d+){1,3}$/, BUILD = /^[0-9a-f]{6,40}$/, BUNDLE = /^[0-9a-f]{10}$/;
const order = (a, b) => a.localeCompare(b, 'en', { numeric: true });

if (process.argv.includes('--check')) {
  const built = assemble();
  if (readFileSync(at(NAME), 'utf8') !== built) fail(`${NAME} is not what src/ builds: change src/, then run node build.mjs`);
  const version = read(built, 'version'), [low, ...builds] = read(built, 'builds').split(' ');
  if (read(built, 'VERSION') !== version) fail(`@version is ${version} and VERSION is ${read(built, 'VERSION')}`);
  if (!VER.test(low) || order(low, version) > 0 || !builds.length || !builds.every((b) => BUILD.test(b)) || builds.at(-1) !== read(built, 'BUILD')) {
    fail(`@builds is not a version up to ${version}, then game builds ending in BUILD`);
  }
  const first = low === version ? null : released(low);
  if (first && code(first) !== code(built)) fail(`@builds says the code is the one of ${low}, but it has changed since: run node build.mjs --version ${version}`);
  if (low !== version && !first) console.error(`the tag v${low} is not here, so @builds is not held against it`);
  const bundlesLine = LINES.bundles.exec(built)?.[2];
  if (bundlesLine !== undefined) {
    const [blow, ...bundles] = bundlesLine.split(' ');
    if (!VER.test(blow) || order(blow, version) > 0 || !bundles.every((b) => BUNDLE.test(b))) {
      fail(`@bundles is not a version up to ${version}, then main-script hashes`);
    }
  }
} else {
  const version = option('version'), build = option('build'), bundle = option('bundle');
  if (version != null) {
    let boot = readFileSync(at(BOOT), 'utf8');
    if (!VER.test(version)) fail('--version takes a version number, such as 6.13.1');
    if (build != null && !BUILD.test(build)) fail('--build takes a game build, such as 34d9d7d808');
    if (bundle != null && !BUNDLE.test(bundle)) fail('--bundle takes a main-script hash, such as b24eef4629');
    const now = build ?? read(boot, 'BUILD'), was = read(boot, 'version');
    const tags = (git('tag', '--list', 'v*') ?? '').split('\n').map((t) => t.slice(1)).filter((v) => VER.test(v));
    const last = tags.filter((v) => order(v, version) < 0).sort(order).at(-1);
    if (!last || (was !== version && !tags.includes(was))) fail('the tag of the release before is not here: run git fetch --tags');
    const before = released(last), [low, ...builds] = LINES.builds.exec(before)?.[2].split(' ') ?? [];
    const [blow, ...bundles] = LINES.bundles.exec(before)?.[2]?.split(' ') ?? [];
    const same = !!low && code(before) === code(assemble());
    if (bundle == null && !same && LINES.bundles.test(boot)) fail('the code changed: --bundle names the main-script hash it is verified on');
    const lines = [['version', version], ['VERSION', version], ['BUILD', now],
      ['builds', same ? [low, ...builds.filter((b) => b !== now), now].join(' ') : `${version} ${now}`]];
    if (bundle != null) lines.push(['bundles', same ? [blow, ...bundles.filter((b) => b !== bundle), bundle].join(' ') : `${version} ${bundle}`]);
    for (const [line, value] of lines) boot = write(boot, line, value);
    writeFileSync(at(BOOT), boot);
    console.log(`${version} for ${now}: ${same ? `the code is still the one of ${low}, copies since then run on without an update` : 'new code, every copy needs the update'}`);
  } else if (build != null || bundle != null) fail('--build and --bundle go with --version');
  writeFileSync(at(NAME), assemble());
}
