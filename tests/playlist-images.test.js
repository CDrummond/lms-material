// Run with: node --test tests/*.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

test('the image of a streaming playlist keeps its URL until the next scan', () => {
    const material = load();
    const first = image(material, { url: 'qobuz://1.qbz' }, 1000);
    assert.equal(image(material, { url: 'qobuz://1.qbz' }, 2000), first);
    vm.runInContext('lmsLastScan = "101"', material);
    assert.notEqual(image(material, { url: 'qobuz://1.qbz' }, 2000), first);
});

test('the image of a local playlist changes with its file', () => {
    const material = load();
    assert.equal(image(material, { url: 'file:///a.m3u', mtime: 7 }, 1000), 'material/playlists/Mix?ts=7');
});

function image(material, playlist, now) {
    material.now = now;
    material.data = { params: ['', ['material-skin', 'playlists', 0, 100]], result: { count: 1, playlists_loop: [{ id: 1, playlist: 'Mix', ...playlist }] } };
    return vm.runInContext('Date.prototype.getTime = () => now; parseBrowseResp(data, undefined, { pinned: new Set() }).items[0].image', material);
}

// Run the real parser, with just enough of a browser and of index.html's settings to load the files it needs.
function load() {
    const context = vm.createContext({ console, URLSearchParams, navigator: { userAgent: '' }, document: {},
        location: { hash: '', search: '', href: '', pathname: '/material/' }, localStorage: { getItem: () => null },
        matchMedia: () => ({ matches: false }), Vue: Object.assign(function() {}, { component() {}, filter() {} }), lmsOptions: { playlistImages: true }, queryParams: {},
        LMS_VERSION: 90102, LMS_KIOSK_MODE: 0, LMS_P_CD: false, LMS_P_RL: false, LMS_P_MAI: false, lmsLastScan: '100' });
    vm.runInContext('var window = this;', context);
    for (const file of ['constants.js', 'utils.js', 'i18n.js', 'icon-mapping.js', 'emblems.js', 'actions.js', 'customactions.js', 'browse-resp.js']) {
        vm.runInContext(fs.readFileSync(path.join(js, file), 'utf8'), context, { filename: file });
    }
    context.logError = err => { throw err; };
    return context;
}
