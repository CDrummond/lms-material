// Run with: node --test tests/*.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('keep the 25 most recently used browse icons, reusing their images', () => {
    const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');
    const utils = fs.readFileSync(path.join(js, 'utils.js'), 'utf8');
    const source = utils.match(/const keptSvgs = [\s\S]*?function keepSvg\([\s\S]*?\n}/)[0];
    const { keepSvg, keptSvgs } = vm.runInNewContext(source + '\n({ keepSvg, keptSvgs })', { Image: class {} });

    for (let i = 0; i < 25; ++i) {
        keepSvg('icon' + i);
    }
    const first = keptSvgs.get('icon0');
    assert.equal(first.src, 'icon0');
    assert.equal(keepSvg('icon0'), 'icon0');
    keepSvg('icon25');

    assert.equal(keptSvgs.size, 25);
    assert.equal(keptSvgs.get('icon0'), first);
    assert.equal(keptSvgs.has('icon1'), false);
    assert.equal(keptSvgs.get('icon25').src, 'icon25');
});
