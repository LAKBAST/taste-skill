import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skill = join(root, 'skills', 'taste-skill');
const scratch = join(root, '.taste-skill');

function fixture(t) {
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, 'client-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function cli(cwd, script, args = [], status = 0) {
  const result = spawnSync(process.execPath, [script, ...args], { cwd, encoding: 'utf8', windowsHide: true });
  assert.ifError(result.error);
  assert.equal(result.status, status, result.stdout + result.stderr);
  return result.stdout;
}

function json(dir, file) {
  return JSON.parse(readFileSync(join(dir, '.taste-skill', file), 'utf8'));
}

test('brand prints client families and loads the weight requested by the brief', t => {
  const dir = fixture(t);
  const start = join(skill, 'scripts', 'start.mjs');
  const brand = ['brand', '--page', 'place', '--bg', '#f8f2e8', '--ink', '#221f1b', '--accent', '#9c392d'];
  const fonts = ['--display', 'Playfair Display', '--text', 'Source Sans 3'];
  const css = cli(dir, start, [...brand, ...fonts, '--display-weight', '650', '--mono', 'IBM Plex Mono', '--muted', '#cecac2']);
  assert.match(css, /--font-display: "Playfair Display",/);
  assert.match(css, /--font-text: "Source Sans 3",/);
  assert.match(css, /--font-mono: "IBM Plex Mono",/);
  assert.match(css, /--display-weight: 650;/);
  // a client muted too light to read is darkened, as for dealt palettes (contrast wins)
  assert.doesNotMatch(css, /--p-muted: #cecac2;/);
  const link = new URL(css.match(/<link href="(https:\/\/fonts\.googleapis\.com\/[^"]+)"/)[1]);
  assert.deepEqual(link.searchParams.getAll('family'), ['Playfair Display:wght@650', 'Source Sans 3:wght@400;500', 'IBM Plex Mono:wght@400;500']);
  assert.equal(link.searchParams.get('display'), 'swap');
  assert.match(cli(dir, start, [...brand, ...fonts, '--type', 'geist']), /--display-tracking: -0\.035em;/);
  assert.match(cli(dir, start, [...brand, '--type', 'albert']), /--font-display: "Albert Sans",/);
  cli(dir, start, [...brand, '--display', 'Playfair Display'], 2);

  const paletteOnly = cli(dir, start, ['deal', '--page', 'place', '--trade', 'cafe', '--palettes-only', '--no-recent']);
  assert.doesNotMatch(paletteOnly, /^TYPE for/m);
  const palette = paletteOnly.match(/^  ([\w-]+) +.+ bg #/m)[1];
  assert.match(cli(dir, start, ['css', '--page', 'place', '--palette', palette, ...fonts]), /--font-display: "Playfair Display",/);
  assert.deepEqual(json(dir, 'history.json').palettes, [palette]);
  assert.deepEqual(json(dir, 'history.json').types, []);
});

test('gate persists contact flags and rechecks when client moment IDs change', t => {
  const dir = fixture(t);
  const scripts = join(dir, 'kit', 'scripts');
  const layout = join(dir, 'kit', 'assets', 'layout');
  mkdirSync(scripts, { recursive: true });
  mkdirSync(layout, { recursive: true });
  for (const file of ['gate.mjs', 'client.mjs']) copyFileSync(join(skill, 'scripts', file), join(scripts, file));
  // Capture the real gate's arguments without starting Chrome. A finding keeps the build open for later rounds.
  writeFileSync(join(scripts, 'consistency.mjs'), `
    import { writeFileSync } from 'node:fs';
    writeFileSync('.taste-skill/check-args.json', JSON.stringify(process.argv.slice(2)));
    console.log(JSON.stringify({ widths: [{ width: 1440, findings: [{ check: 'fixture', sev: 'FAIL' }] }] }));
  `);
  writeFileSync(join(scripts, 'copy-lint.mjs'), 'console.log(JSON.stringify({ files: [{ findings: [] }] }));');
  writeFileSync(join(layout, 'check.mjs'), 'console.log("[]");');
  const gate = join(scripts, 'gate.mjs');
  const first = 'Weserstraße 58, 12045 Berlin|+354 555 0142';
  const corrected = 'Weserstraße 60, 12045 Berlin|+354 555 0142';
  cli(dir, gate, ['--address-allow', first, '--start', 'index.html', '--rounds', '10']);
  assert.equal(json(dir, 'build.json').page, 'index.html');
  assert.equal(json(dir, 'build.json').addressAllow, first);
  writeFileSync(join(dir, 'index.html'), '<main><section>Repairs</section></main>');
  const run = (args = []) => cli(dir, gate, ['--profile', '.taste-skill/chrome', ...args], 1);
  const checked = flag => {
    const args = json(dir, 'check-args.json');
    return args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
  };
  run();
  assert.equal(checked('--address-allow'), first);
  run(['--address-allow', corrected]);
  assert.equal(checked('--address-allow'), corrected);
  assert.equal(json(dir, 'build.json').addressAllow, corrected);
  assert.equal(json(dir, 'gate.json').marker.addressAllow, corrected);
  assert.equal(checked('--client-moments'), '');

  writeFileSync(join(dir, '.taste-skill', 'client.json'), '{"moments":["client-scroll"]}');
  run();
  assert.equal(checked('--client-moments'), 'client-scroll');
  assert.equal(checked('--address-allow'), corrected);
  run(['--address-allow', '']);
  assert.equal(checked('--address-allow'), undefined);
  assert.equal(json(dir, 'build.json').addressAllow, '');
  writeFileSync(join(dir, '.taste-skill', 'client.json'), '{"moments":"client-scroll"}');
  assert.match(cli(dir, gate, [], 3), /moments must be an array of moment IDs/);
});

test('moments audit accepts the brief’s IDs and still rejects other unknown IDs', t => {
  const dir = fixture(t);
  const moments = resolve(skill, 'scripts', 'moments.mjs');
  const page = join(dir, 'index.html');
  const html = id => `<script src="assets/system.js"></script><main><section data-moment="${id}"></section></main>`;
  const args = ['check', page, '--page', 'service'];
  writeFileSync(page, html('counter-rolls'));
  assert.match(cli(dir, moments, args, 1), /counter-rolls does not fit a service page/);
  mkdirSync(join(dir, '.taste-skill'));
  writeFileSync(join(dir, '.taste-skill', 'client.json'), '{"moments":["counter-rolls","client-scroll"]}');
  assert.match(cli(dir, moments, args), /  ok/);
  writeFileSync(page, html('client-scroll'));
  assert.match(cli(dir, moments, args), /  ok/);
  writeFileSync(page, html('undeclared'));
  assert.match(cli(dir, moments, args, 1), /undeclared is not a moment/);
});
