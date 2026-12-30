'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ids = [5, 9, 7, 3, 2, 8, 6, 4];

test('Next on All Tracks inserts one list without reversing the tracks on screen', () => {
    const { view, sent, INSERT_ALL_ACTION } = browse('title');
    view.headerAction(INSERT_ALL_ACTION);
    const displayed = Array.from(view.items, item => item.id);
    assert.deepEqual({ sent, displayed }, {
        sent: [['playlistcontrol', 'cmd:insert', 'track_id:5,9,7,3,2,8,6,4']],
        displayed: ids.map(id => 'track_id:' + id)
    });
});

test('a selection inserts only selected tracks in display order, not click order', () => {
    const { view, sent, INSERT_ACTION } = browse('title');
    view.selection = new Set([2, 0]);
    view.actionSelectedItems(INSERT_ACTION);
    assert.deepEqual(sent, [['playlistcontrol', 'cmd:insert', 'track_id:5,7']]);
});

test('Next on a group inserts only its tracks in order', () => {
    const { view, sent, INSERT_ALL_ACTION } = browse('albumtrack');
    view.itemAction(INSERT_ALL_ACTION, view.items.find(item => item.title === 'Second'));
    assert.deepEqual(sent, [['playlistcontrol', 'cmd:insert', 'track_id:2,8,6,4']]);
});

test('with album headings only the individual insert commands run backwards', () => {
    const { view, sent, INSERT_ALL_ACTION, ADD_ALL_ACTION, PLAY_ALL_ACTION } = browse('albumtrack');
    for (const act of [INSERT_ALL_ACTION, ADD_ALL_ACTION, PLAY_ALL_ACTION]) {
        view.headerAction(act);
    }
    const [insert, add, play] = sent.map(cmd => JSON.parse(cmd[2].slice('commands:'.length)).map(c => c.slice(0, 3)));
    assert.deepEqual(add, ids.map(id => ['playlistcontrol', 'cmd:add', 'track_id:' + id]));
    assert.deepEqual(play, [['playlist', 'clear'], ['playlistcontrol', 'cmd:load', 'track_id:5'], ...add.slice(1)]);
    assert.deepEqual(insert, ids.slice().reverse().map(id => ['playlistcontrol', 'cmd:insert', 'track_id:' + id]));
});

for (const grouped of [false, true]) {
    test('Next inserts the chosen disc in order ' + (grouped ? 'from allItems' : 'from the track list'), async () => {
        const { view, sent, context, INSERT_ACTION, STD_ITEM_ALBUM, MULTI_DISC_ALBUM } = browse('title');
        const album = { id: 'album_id:1', stdItem: STD_ITEM_ALBUM, multi: MULTI_DISC_ALBUM };
        context.lmsList = async () => ({ data: tracks('tracknum') });
        context.choose = async (title, discs) => discs[1];
        if (grouped) {
            const { items } = context.parseBrowseResp(tracks('tracknum'), album, view.options);
            context.parseBrowseResp = () => ({ items: [{ ...items[0], allItems: items.slice(1, 5) }] });
        }
        view.itemAction(INSERT_ACTION, album);
        await new Promise(resolve => setImmediate(resolve));
        assert.deepEqual(sent, [['playlistcontrol', 'cmd:insert', 'track_id:5,9,7,3']]);
    });
}

function tracks(sort) {
    const titles_loop = ids.map((id, i) => ({ id, title: 'Track ' + i, artist: 'Artist', tracknum: i % 4 + 1,
        album: sort === 'tracknum' ? 'Double' : i < 4 ? 'First' : 'Second', disc: sort === 'tracknum' ? (i < 4 ? 1 : 2) : undefined }));
    return { params: ['player', ['tracks', 0, 1000, 'sort:' + sort]], result: { count: titles_loop.length, titles_loop } };
}

// Run the browse page from a library response through to the commands sent to LMS.
function browse(sort) {
    const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');
    const sent = [];
    const context = vm.createContext({ console, URLSearchParams, navigator: { userAgent: '' }, document: {},
        location: { hash: '', search: '', href: '', pathname: '/material/' }, localStorage: { getItem: () => null },
        matchMedia: () => ({ matches: false }), Vue: Object.assign(function() {}, { component: (name, def) => def, filter() {} }),
        lmsOptions: {}, queryParams: {}, LMS_VERSION: 90102, LMS_MAX_PLAYLIST_EDIT_SIZE: 1000, LMS_KIOSK_MODE: 0, LMS_P_CD: false, LMS_P_RL: false, LMS_P_MAI: false,
        storeClickOrTouchPos() {}, lmsCommand(player, command) { sent.push([...command].slice(0, 3)); return new Promise(() => {}); } });
    vm.runInContext('var window = this;', context);
    for (const file of ['constants.js', 'utils.js', 'utils-deferred.js', 'i18n.js', 'icon-mapping.js', 'emblems.js', 'actions.js',
                        'standarditems.js', 'customactions.js', 'itemlinks.js', 'browse-resp.js', 'browse-functions.js', 'browse-page.js']) {
        vm.runInContext(fs.readFileSync(path.join(js, file), 'utf8'), context, { filename: file });
    }
    context.logError = err => { throw err; };
    context.bus.$emit = () => {};
    const current = { id: 'currentaction:1' }, options = { pinned: new Set() };
    const { items } = context.parseBrowseResp(tracks(sort), current, options);
    const view = { ...context.lmsBrowse.methods, items, current, options, history: [{ current: { id: 'artist_id:1' } }],
        $store: { state: { visibleMenus: new Set() } }, playerId: () => 'player', clearSelection() {}, nextReqId() {} };
    const actions = vm.runInContext('({INSERT_ACTION, INSERT_ALL_ACTION, ADD_ALL_ACTION, PLAY_ALL_ACTION, STD_ITEM_ALBUM, MULTI_DISC_ALBUM})', context);
    return { view, sent, context, ...actions };
}
