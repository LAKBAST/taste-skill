import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const skill = join(root, 'skills', 'taste-skill');
const scratch = join(root, '.taste-skill');
const limit = 'GATE: QUICK-LIMIT (run the full gate to close)';

function fixture(t) {
  mkdirSync(scratch, { recursive: true });
  const dir = mkdtempSync(join(scratch, 'quick-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const scripts = join(dir, 'kit', 'scripts');
  const layout = join(dir, 'kit', 'assets', 'layout');
  mkdirSync(scripts, { recursive: true });
  mkdirSync(layout, { recursive: true });
  for (const file of ['gate.mjs', 'client.mjs']) copyFileSync(join(skill, 'scripts', file), join(scripts, file));

  // Exercise the real CLI and state with Node stand-ins for the checkers.
  const log = join(dir, '.taste-skill', 'checks.log');
  writeFileSync(join(scripts, 'consistency.mjs'), `
    import { appendFileSync } from 'node:fs';
    appendFileSync('.taste-skill/checks.log', 'check\\n');
    console.log(JSON.stringify({ widths: [{ width: 1440, findings: [{ check: 'fixture', sev: 'FAIL' }] }] }));
  `);
  writeFileSync(join(layout, 'check.mjs'), 'console.log("[]");');
  writeFileSync(join(scripts, 'copy-lint.mjs'), 'console.log(JSON.stringify({ files: [{ findings: [] }] }));');

  const edit = text => writeFileSync(join(dir, 'index.html'), `<main><section>${text}</section></main>`);
  edit('Repairs');
  const stateFile = join(dir, '.taste-skill', 'gate.json');
  const state = () => JSON.parse(readFileSync(stateFile, 'utf8'));
  const checks = () => readFileSync(log, 'utf8').trim().split('\n').length;
  const run = (args, status = 0) => {
    const result = spawnSync(process.execPath, [join(scripts, 'gate.mjs'), '--profile', '.taste-skill/chrome', ...args], {
      cwd: dir, input: '{}', encoding: 'utf8', windowsHide: true, timeout: 10_000,
    });
    assert.ifError(result.error);
    assert.equal(result.status, status, result.stdout + result.stderr);
    return result.stdout.trim();
  };
  return { dir, edit, stateFile, state, checks, run };
}

test('the sixth quick run skips checks and the full gate still closes on round three', t => {
  const { edit, run, state, checks } = fixture(t);
  run(['--start', 'index.html']);
  for (let i = 1; i <= 5; i++) {
    assert.match(run(['--quick'], 1), /GATE: QUICK 1 \(not a round; run without --quick to finish\)$/);
    assert.equal(state().quickCount, i);
  }
  assert.equal(state().round, 0);
  const exhausted = run(['--quick'], 1);
  assert.match(exhausted, /quick-run budget is exhausted/);
  assert.equal(exhausted.split('\n').at(-1), limit);
  assert.equal(checks(), 5);
  assert.equal(state().quickCount, 5);

  for (let round = 1; round <= 3; round++) {
    edit(`Repairs ${round}`);
    const expected = round < 3 ? `GATE: FAIL 1 (round ${round} of 3)` : 'GATE: OPEN 1 (rounds used up)';
    assert.equal(run([], 1).split('\n').at(-1), expected);
    assert.equal(state().round, round);
    assert.equal(state().quickCount, 5);
    if (round < 3) assert.equal(run(['--quick'], 1).split('\n').at(-1), limit);
  }
});

test('--quick-max 2 survives re-arming and only a new build resets the budget', t => {
  const { dir, run, state, checks } = fixture(t);
  // Place the value before the page to exercise positional parsing.
  run(['--start', '--quick-max', '2', 'index.html']);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  const marker = join(dir, '.taste-skill', 'build.json');
  renameSync(marker, join(dir, '.taste-skill', 'saved-build.json'));
  run(['--start', 'index.html', '--quick-max', '4']);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  assert.equal(run(['--quick'], 1).split('\n').at(-1), limit);
  assert.equal(checks(), 2);

  run(['--start', '--new', 'index.html']);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  assert.equal(state().quickCount, 1);
});

test('the time limit starts at the first quick run and uses the configured minutes', t => {
  const { run, state, stateFile, checks } = fixture(t);
  run(['--start', '--quick-minutes', '20', 'index.html']);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  const first = state();
  assert.ok(first.quickFirstAt > 0);
  const ageFirstRun = minutes => writeFileSync(stateFile, JSON.stringify({ ...state(), quickFirstAt: Date.now() - minutes * 60_000 }));
  ageFirstRun(15);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  ageFirstRun(21);
  assert.equal(run(['--quick'], 1).split('\n').at(-1), limit);
  assert.equal(checks(), 2);
});

test('quick exhaustion never blocks a hook or changes what a normal hook checks', t => {
  const { run, state, checks } = fixture(t);
  run(['--start', 'index.html', '--quick-max', '1']);
  assert.match(run(['--quick'], 1), /GATE: QUICK 1/);
  assert.equal(run(['--quick'], 1).split('\n').at(-1), limit);
  assert.equal(run(['--hook', 'codex', '--quick']), '');
  assert.equal(state().history.at(-1).decision, 'allow');
  assert.equal(checks(), 1);

  const verdict = JSON.parse(run(['--hook', 'codex']));
  assert.equal(verdict.decision, 'block');
  assert.match(verdict.reason, /fixture/);
  assert.equal(checks(), 2);
  assert.equal(state().quickCount, 1);
});
