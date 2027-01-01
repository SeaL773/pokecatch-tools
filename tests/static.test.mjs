// The game keeps six of the page's APIs under watch and uploads with the save whatever stands hooked there (its
// Clock module; the ban code rt). Calling through the page's window is safe; replacing one of the six is not, not
// once, not for one player.
import assert from 'node:assert/strict';
import test from 'node:test';
import { source } from './source.mjs';

test('the source never replaces an API the game keeps under watch', () => {
  assert.doesNotMatch(source, /\.(Date|setTimeout|setInterval)\s*=[^=>]/);
  assert.doesNotMatch(source, /Date\.now\s*=[^=>]/);
  assert.doesNotMatch(source, /performance\.now\s*=[^=>]/);
  // One gives way, behind its own switch and a risk note: Keep awake holds requestAnimationFrame for hidden
  // pages, disguised as native, and nothing else in the script may touch it or answer to another name for it.
  const swaps = [...source.matchAll(/window\.requestAnimationFrame\s*=[^=>]/g)];
  assert.equal(swaps.length, 1);
  const at = source.indexOf('window.requestAnimationFrame = ');
  assert.ok(at > source.indexOf('// ---------- Background keep-alive') && at < source.indexOf('// ---------- What the page would report'));
});
