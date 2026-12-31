'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'iframe-dialog.js'), 'utf8');
const functions = source.slice(source.indexOf('function iframePageInfo('), source.indexOf('function remapClassicSkinIcons('));

function setup(hash, unlockAll) {
    const opened = [];
    const location = { href: 'http://lms:9000/material/', origin: 'http://lms:9000', pathname: '/material/', search: '', hash: hash || '' };
    const context = { URL, setTimeout() {}, PAGE_URL_HASH: '#page=', IFRAME_HOME_NAVIGATES_BROWSE_HOME: 1,
        store: { state: { unlockAll, player: { id: '00:11:22:33:44:55' } } },
        bus: { $emit(...args) { opened.push(args); } },
        window: { location, history: { state: { pos: 3 }, replaceState(state, title, url) { location.hash = url.includes('#') ? url.slice(url.indexOf('#')) : ''; } } } };
    vm.createContext(context);
    vm.runInContext(functions, context);
    return { context, location, opened };
}

test('a page is the same before and after it was saved', () => {
    const { context } = setup();
    assert.ok(context.isSameIframePage('/material/settings/player/audio.html?player=00:11:22:33:44:55',
        'http://lms:9000/material/settings/player/audio.html?playerid=00%3A11%3A22%3A33%3A44%3A55'));
    assert.ok(!context.isSameIframePage('/material/settings/server/basic.html', '/material/settings/server/interface.html'));
    assert.ok(!context.isSameIframePage('/log?lines=100', '/log?lines=500'));
});

test('pages in the address bar are opened again', () => {
    const { context, location, opened } = setup('', true);
    context.setPageUrlHash('/material/plugins/X/settings/basic.html');
    assert.equal(location.hash, '#page=/material/plugins/X/settings/basic.html');
    context.openPageFromUrlHash();
    assert.deepEqual(opened.pop().slice(0, 3), ['dlg.open', 'serversettings', '/material/plugins/X/settings/basic.html']);

    context.setPageUrlHash('/material/settings/player/audio.html?player=00:11:22:33:44:55', '/material/settings/player/basic.html?player=00:11:22:33:44:55', 'A & B');
    context.openPageFromUrlHash();
    const args = opened.pop();
    assert.equal(args[2], '/material/settings/player/basic.html?player=00:11:22:33:44:55');
    assert.equal(args[3], 'A & B');
    assert.equal(args[6], '00:11:22:33:44:55');
    assert.equal(args[8], '/material/settings/player/audio.html?player=00:11:22:33:44:55');

    context.setPageUrlHash(undefined);
    assert.equal(location.hash, '');
});

test('settings are not opened if locked, nor pages of other servers', () => {
    for (const [hash, unlockAll] of [['#page=/material/settings/server/basic.html', false], ['#page=//example.com/', true],
                                     ['#page=/x&base=javascript:alert(1)', true], ['#page=/x&base=http://example.com/', true], ['#page=%', true]]) {
        const { context, opened } = setup(hash, unlockAll);
        context.openPageFromUrlHash();
        assert.equal(opened.length, 0, hash);
    }
});
