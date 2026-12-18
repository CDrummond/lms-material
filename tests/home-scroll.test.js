// Run with: node --test tests/*.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'browse-functions.js');

test('home is scrolled to where it was', () => {
    // From one level, from three, and if the request that was to fill the view has failed
    for (const [code, levels] of [['browseGoBack(view)', 1], ['browseGoHome(view)', 3], ['browseGoHome(view, false)', 1]]) {
        const { scrolled, context } = load(levels);
        vm.runInContext(code, context);
        assert.deepEqual(scrolled, [370]);
    }
});

function load(levels) {
    const scrolled = [];
    const view = { $store: { state: { detailedHomeItems: [] } }, history: Array.from({ length: levels }, (_, i) => ({ pos: 370 + i })), scrollElement: {}, grid: {}, top: [],
                   $nextTick: f => f.call(view), getHomeExtra() {}, setBgndCover() {}, filterJumplist() {}, layoutGrid() {} };
    const context = vm.createContext({ view, window: {}, setTimeout: f => f(), clearTimeout() {}, setScrollTop: (view, pos) => scrolled.push(pos), IS_MOBILE: true,
        GRID_MIN_HEIGHT: 0, GRID_STANDARD: 0, VLIB_ACTION: 1, USE_LIST_ACTION: 2, USE_GRID_ACTION: 3, USE_ALT_GRID_ACTION: 4 });
    const functions = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    vm.runInContext(['browseFetchHome', 'browseGoHome', 'browseGoBack'].map(name => functions.match(new RegExp('^function ' + name + '\\([\\s\\S]*?\\n\\}$', 'm'))[0]).join('\n'), context);
    return { scrolled, context };
}
