import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const script = fileURLToPath(new URL('../skills/taste-skill/scripts/photos.mjs', import.meta.url));
const library = new URL('../skills/taste-skill/assets/photos/', import.meta.url);
const cli = (...args) => execFileSync(process.execPath, [script, ...args, '--no-recent'], { encoding: 'utf8' });
const catalog = cli('list');

for (const trade of ['garage', 'barber']) {
  test(`${trade} lists and deals local Commons photographs`, () => {
    const listed = catalog.match(new RegExp(`^  ${trade} +\\d+ \\(\\s*(\\d+) detail frames dealt by default`, 'm'));
    assert.ok(listed && Number(listed[1]) >= 8, `${trade} needs at least eight dealable details`);
    const photos = JSON.parse(cli('list', '--trade', trade, '--json'));
    assert.ok(photos.length >= 8 && photos.length <= 12, `${trade} needs 8–12 catalog photos`);
    for (const photo of photos) {
      assert.equal(photo.source, 'commons', photo.id);
      assert.ok(photo.by?.trim(), `${photo.id} needs an author`);
      assert.match(photo.licence, /^(CC0|CC BY(?:-SA)? \d|Public domain)/i);
      assert.equal(new URL(photo.licenceUrl).hostname, 'creativecommons.org', photo.id);
      assert.match(photo.page, /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
      assert.ok(photo.files?.some(file => file.w === 1200), `${photo.id} needs a 1200px WebP`);
      for (const file of photo.files) {
        assert.match(file.file, /\.webp$/);
        const bytes = readFileSync(new URL(file.file, library));
        assert.equal(bytes.toString('ascii', 0, 4), 'RIFF', file.file);
        assert.equal(bytes.toString('ascii', 8, 12), 'WEBP', file.file);
      }
    }

    const deal = JSON.parse(cli('pick', '--trade', trade, '--seed', 'photo-trades', '--json'));
    assert.equal(deal.trade, trade);
    assert.ok(deal.photos.length > 0, `pick returned no photos for ${trade}`);
    for (const photo of deal.photos) {
      assert.ok(photos.some(entry => entry.id === photo.id), `${photo.id} is outside ${trade}`);
    }
  });
}
