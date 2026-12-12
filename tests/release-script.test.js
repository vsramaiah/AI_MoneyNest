const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

test('release script is deterministic and changes hash when shell content changes', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'moneynest-release-'));
  try {
    fs.mkdirSync(path.join(dir, 'scripts'));
    fs.copyFileSync(require.resolve('../price-utils.js'), path.join(dir, 'price-utils.js'));
    fs.copyFileSync(path.join(__dirname, '../scripts/bump-version.mjs'), path.join(dir, 'scripts/bump-version.mjs'));
    fs.writeFileSync(path.join(dir, 'README.md'), 'App version: old\n');
    fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ description: 'Offline tracker' }));
    fs.writeFileSync(path.join(dir, 'index.html'), 'one');
    fs.writeFileSync(path.join(dir, 'offline.html'), 'offline');
    fs.writeFileSync(path.join(dir, 'moneynest-app.html'), '<script src="money.js?v=old"></script>');
    fs.writeFileSync(path.join(dir, 'money.js'), 'window.test = true;');
    fs.writeFileSync(path.join(dir, 'service-worker.js'), 'const VERSION = "old";\nconst OFFLINE_FALLBACK_URL = "./offline.html";\nconst APP_SHELL = ["./", "./manifest.json", "./moneynest-app.html", "./money.js?v=old", OFFLINE_FALLBACK_URL];\n');
    const run = () => { const result = spawnSync(process.execPath, [path.join(dir, 'scripts/bump-version.mjs')], { encoding: 'utf8' }); assert.equal(result.status, 0, result.stderr); return fs.readFileSync(path.join(dir, 'service-worker.js'), 'utf8'); };
    const first = run();
    assert.match(first, /moneynest-[0-9a-f]{8}/);
    assert.equal(run(), first);
    assert.match(fs.readFileSync(path.join(dir, 'moneynest-app.html'), 'utf8'), /money\.js\?v=moneynest-[0-9a-f]{8}/);
    assert.match(fs.readFileSync(path.join(dir, 'README.md'), 'utf8'), /App version: 2\.3\.4/);
    assert.doesNotMatch(JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8')).description, /v2\.3\.4/);
    fs.writeFileSync(path.join(dir, 'index.html'), 'two');
    assert.notEqual(run(), first);
  } finally {
    if (path.dirname(path.resolve(dir)) !== path.resolve(os.tmpdir())) throw new Error('Unexpected temporary directory');
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
