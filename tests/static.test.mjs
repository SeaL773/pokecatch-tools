// The game keeps six of the page's APIs under watch and uploads with the save whatever stands hooked there (its
// Clock module; the ban code rt). Calling through the page's window is safe; replacing one of the six is not, not
// once, not for one player.
import assert from 'node:assert/strict';
import test from 'node:test';
import { source } from './source.mjs';

test('the source never replaces an API the game keeps under watch', () => {
  assert.doesNotMatch(source, /\.(Date|setTimeout|setInterval|requestAnimationFrame)\s*=[^=>]/);
  assert.doesNotMatch(source, /Date\.now\s*=[^=>]/);
  assert.doesNotMatch(source, /performance\.now\s*=[^=>]/);
});
