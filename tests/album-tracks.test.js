'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');
const material = load();
const APPS = material.SECTION_APPS, ONLINE_ALBUM = material.STD_ITEM_ONLINE_ALBUM;
const ALBUM = { title: 'Inside Problems', section: APPS, stdItem: ONLINE_ALBUM };

test('an online album is a plain list, no matter from where it was opened', () => {
    for (const id of ['tidal.21', 'tidal.1.1.5', '2']) {
        assert.deepEqual(look(tracks(3), { ...ALBUM, id }), { tiles: false, images: 0 }, id);
    }
    assert.deepEqual(look(tracks(3), { ...ALBUM, id: 'item_id:6' }, 'favorites'), { tiles: false, images: 0 });
});

test('the number of its tracks does not matter', () => {
    assert.deepEqual(look(tracks(1), { ...ALBUM, id: 'tidal.1.1.5' }), { tiles: false, images: 0 });
    assert.deepEqual(look(tracks(150), { ...ALBUM, id: 'tidal.1.1.5' }), { tiles: false, images: 0 });
});

test('different images of its tracks are kept', () => {
    const list = tracks(3);
    list[1].icon = '/imageproxy/other/image.jpg';
    assert.equal(look(list, { ...ALBUM, id: 'tidal.1.1.5' }).images, 3);
});

test('other lists of tracks keep their images', () => {
    assert.deepEqual(look(tracks(3), { id: 'tidal.1.1', title: 'Top Tracks', section: APPS }), { tiles: true, images: 3 });
});

test('the picture of the artist in "More" of an album is kept', () => {
    const list = [{ text: 'Artist: Andrew Bird', type: 'link', icon: '/imageproxy/bird/image.jpg' }, { text: 'Year: 2022', type: 'text' }];
    assert.equal(look(list, { ...ALBUM, id: 'tidal.1.1.5' }).images, 1);
});

function look(item_loop, parent, command = 'tidal') {
    const params = ['player', [command, 'items', 0, 1000, 'menu:1']];
    const result = { offset: 0, count: item_loop.length, window: { windowStyle: 'icon_list' }, item_loop };
    const resp = material.parseBrowseResp({ params, result }, parent, { pinned: new Set() });
    assert.equal(resp.items.length, item_loop.length);
    return { tiles: resp.canUseGrid, images: resp.items.filter(i => i.image || i.icon || i.svg).length };
}

function tracks(count) {
    return Array.from({ length: count }, (_, i) => ({ text: 'Track ' + i + '\nAndrew Bird', type: 'audio', icon: '/imageproxy/cover/image.jpg',
        presetParams: { favorites_url: 'tidal://' + i + '.flc', favorites_type: 'audio' } }));
}

// Run the real parser, with just enough of a browser and of index.html's settings to load the files it needs.
function load() {
    const context = vm.createContext({ console, URLSearchParams, navigator: { userAgent: '' }, document: {},
        location: { hash: '', search: '', href: '', pathname: '/material/' }, localStorage: { getItem: () => null },
        matchMedia: () => ({ matches: false }), Vue: Object.assign(function() {}, { component() {}, filter() {} }), lmsOptions: {}, queryParams: {},
        LMS_VERSION: 90102, LMS_KIOSK_MODE: 0, LMS_P_CD: false, LMS_P_RL: false, LMS_P_MAI: false });
    vm.runInContext('var window = this;', context);
    for (const file of ['constants.js', 'utils.js', 'i18n.js', 'icon-mapping.js', 'emblems.js', 'actions.js', 'customactions.js', 'browse-resp.js']) {
        vm.runInContext(fs.readFileSync(path.join(js, file), 'utf8'), context, { filename: file });
    }
    context.logError = err => { throw err; };
    return vm.runInContext('({parseBrowseResp, SECTION_APPS, STD_ITEM_ONLINE_ALBUM})', context);
}
