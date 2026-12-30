// node src/season.test.mjs
import assert from 'node:assert/strict';
import { seasonalTheme } from './season.js';

assert.equal(seasonalTheme(new Date(2026, 10, 30)), null);
assert.equal(seasonalTheme(new Date(2026, 11, 1)), 'hiver');
assert.equal(seasonalTheme(new Date(2027, 0, 15)), 'hiver');
assert.equal(seasonalTheme(new Date(2027, 2, 31)), 'hiver');
assert.equal(seasonalTheme(new Date(2027, 3, 1)), null);
assert.equal(seasonalTheme(new Date(2027, 6, 14)), null);

console.log('season.test.mjs OK');
