'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', 'home-lists.js'), 'utf8');

// A plugin's menu. Positions in it are what an item_id consists of.
const menu = () => [
    { text: 'Home' },
    { text: 'Featured', items: [
        { text: 'New', items: [{ text: 'Playlists' }, { text: 'Albums', items: [{ text: 'New album\nArtist' }] }] },
        { text: 'Recommended', items: [{ text: 'Playlists' }, { text: 'Albums', items: [{ text: 'Good album\nArtist' }] }] },
    ] },
];

function setup(entries, params = ['menu:tidal', 'item_id:1.1.1']) {
    const requests = [];
    const context = vm.createContext({
        getLocalStorageVal: (key, def) => def,
        setLocalStorageVal() {},
        arraysEqual: (a, b) => JSON.stringify(a) == JSON.stringify(b),
        LMS_BATCH_SIZE: 25000,
        lmsCommand: async (player, command) => {
            requests.push(command);
            const id = command.find(p => ('' + p).startsWith('item_id:'));
            let items = entries;
            for (const pos of id ? id.substring(8).split('.') : []) {
                items = (items[parseInt(pos)] || {}).items || [];
            }
            return { data: { result: { count: items.length, item_loop: items.slice(command[2], command[2] + command[3]) } } };
        },
    });
    vm.runInContext(source, context);
    const list = { command: ['tidal', 'items'], params, path: ['Featured', 'Recommended', 'Albums'] };
    context.homeLists.list_1 = list;
    const view = { playerId: () => 'player' };
    const fetch = async () => { const r = await context.fetchHomeList(view, 'list_1', 10); return r && r.item_loop.map(i => i.text); };
    return { context, view, list, requests, fetch };
}

test('the titles on the way to a list are saved with its position', async () => {
    const { context, view, list } = setup(menu());
    assert.deepEqual([...await context.homeListPath(view, list)], ['Featured', 'Recommended', 'Albums']);
});

test('a list that is still where it was is fetched from there', async () => {
    const { fetch, list } = setup(menu());
    assert.deepEqual(await fetch(), ['Good album\nArtist']);
    assert.deepEqual([...list.params], ['menu:tidal', 'item_id:1.1.1']);
});

test('a list is found by its titles if entries were added, or their order changed', async () => {
    const entries = menu();
    entries.unshift({ text: 'What is new' });
    entries[2].items.reverse();
    const { fetch, list } = setup(entries);
    assert.deepEqual(await fetch(), ['Good album\nArtist']);
    assert.deepEqual([...list.params], ['menu:tidal', 'item_id:2.0.1']);
});

test('a list that is gone shows nothing, not the list that took its place', async () => {
    const entries = menu();
    entries[1].items[1].text = 'Top';
    const { fetch, list } = setup(entries);
    assert.equal(await fetch(), undefined);
    assert.deepEqual([...list.params], ['menu:tidal', 'item_id:1.1.1']);
});

test('a command without a position is used as it is', async () => {
    const { context, view, list } = setup(menu(), ['artist_id:5']);
    list.path = undefined;
    assert.equal(await context.homeListPath(view, list), undefined);
});

test('the ID of a browse session is not saved', () => {
    const { context } = setup(menu());
    const { params } = context.homeListCommand({ command: ['music', 'items'], params: ['menu:music', 'item_id:4af3ca8a.0.2', 'features:hi'] });
    assert.deepEqual([...params], ['menu:music', 'item_id:0.2']);
});

test('lists that are no longer shown are forgotten', () => {
    const { context } = setup(menu());
    context.pruneHomeLists(['std_new', 'list_1']);
    assert.ok(context.homeLists.list_1);
    context.pruneHomeLists(['std_new']);
    assert.equal(context.homeLists.list_1, undefined);
});

test('an album is recognised by the cover its tracks share', () => {
    const { context } = setup(menu());
    const isAlbum = (items, id = 'item_id:1') => context.isAlbum({ current: { id }, items });
    const track = image => ({ type: 'audio', image });
    assert.equal(isAlbum([track('a'), track('a')]), true);
    assert.equal(isAlbum([track('a'), track('a'), { title: 'Artist', image: 'b' }, { type: 'text' }]), true);
    assert.equal(isAlbum([{}], 'album_id:5'), true);
    assert.equal(isAlbum([track('a'), track('b')]), false);
    assert.equal(isAlbum([{ type: 'playlist', image: 'a' }]), false);
});

test('a row tells where its contents are from', () => {
    const { context, list } = setup(menu());
    const origin = row => context.homeRowOrigin(row, { tidal: 'TIDAL' });
    Object.assign(context, { i18n: s => s, SEPARATOR: ' - ', DETAILED_HOME_STD_PREFIX: 'std_', DETAILED_HOME_EXPLORE: 'std_explore' });
    assert.equal(origin(context.homeListRows()[0]), 'TIDAL \u203a Featured \u203a Recommended \u203a Albums');
    list.path = undefined;
    list.from = ['My Music', 'Artists', 'Somebody'];
    assert.equal(origin(context.homeListRows()[0]), 'My Music \u203a Artists \u203a Somebody');
    assert.equal(origin({ id: '3rdparty_mix', app: 'tidal' }), 'TIDAL');
    assert.equal(origin({ id: '3rdparty_mix' }), '');
    assert.equal(origin({ id: 'std_new' }), 'My Music');
    assert.equal(origin({ id: 'std_radios', subtitle: 'From favorites' }), 'From favorites');
});
