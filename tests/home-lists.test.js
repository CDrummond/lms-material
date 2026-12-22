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

test('the menu is only looked at if the contents changed', async () => {
    const entries = menu();
    const { context, requests, fetch, list } = setup(entries);
    context.homeListResults.list_1 = { item_loop: [{ text: 'Good album\nArtist' }], count: 1 }; // The order differs
    await fetch();
    assert.equal(requests.length, 1);
    entries[1].items.reverse();
    assert.deepEqual(await fetch(), ['Good album\nArtist']);
    assert.deepEqual([...list.params], ['menu:tidal', 'item_id:1.0.1']);
});

// Rows of 300px each, on a screen that shows two
function setupRows(count) {
    const { context, view } = setup(menu());
    const ids = [...Array(count).keys()].map(i => 'list_' + i);
    const started = [], finish = {}, completed = [];
    let wanted = true, changes = 0;
    for (const id of ids) {
        context.homeLists[id] = {};
        context.homeListResults[id] = 'old';
    }
    Object.assign(view, { isTop: true, scrollElement: { scrollTop: 0, clientHeight: 600 }, $store: { state: { detailedHomeItems: ids } },
        grid: { rows: ids.flatMap(id => [{ header: true, item: { id }, size: 50 }, { size: 250 }]) } });
    context.fetchHomeList = (v, id) => new Promise(resolve => { started.push(id.substring(5)); finish[id.substring(5)] = resolve; });
    context.refreshHomeLists(view, ids, 10, () => wanted, () => changes++, () => completed.push(changes));
    return { view, started, completed, changes: () => changes, leave: () => { wanted = false; },
        finish: async (id, result = 'new') => { finish[id](result); await new Promise(r => setImmediate(r)); } };
}

test('rows on screen are refreshed first, then the others with less requests at once', async () => {
    const { view, started, finish, changes } = setupRows(8);
    assert.deepEqual(started, ['0', '1']);
    await finish('0');
    assert.deepEqual(started, ['0', '1', '2']);
    assert.equal(changes(), 1);
    await finish('1', 'old');
    assert.equal(changes(), 1);
    assert.deepEqual(started, ['0', '1', '2', '3']);
    view.scrollElement.scrollTop = 1800;
    await finish('2');
    assert.deepEqual(started, ['0', '1', '2', '3', '6', '7']);
});

test('rows are drawn together once all on screen are there, and the others at the end', async () => {
    const { finish, completed } = setupRows(4);
    await finish('1');
    assert.deepEqual(completed, []);
    await finish('0');
    assert.deepEqual(completed, [2]);
    await finish('2');
    assert.deepEqual(completed, [2]);
    await finish('3');
    assert.deepEqual(completed, [2, 4]);
});

test('changes are drawn at once, and without waiting too long', () => {
    const { context } = setup(menu());
    const drawn = [], timers = [];
    context.setTimeout = f => timers.push(f);
    context.clearTimeout = () => {};
    context.drawHomeSoon(() => drawn.push('first'));
    context.drawHomeSoon(() => drawn.push('second'));
    assert.deepEqual([timers.length, drawn.length], [1, 0]);
    timers[0]();
    context.drawHomeNow(); // Nothing left to draw
    assert.deepEqual(drawn, ['second']);
});

test('once the user opens something the other rows wait for the next visit', async () => {
    const { started, finish, changes, leave } = setupRows(8);
    leave();
    await finish('0');
    await finish('1');
    assert.deepEqual(started, ['0', '1']);
    assert.equal(changes(), 0);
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

test('a row says whose albums it has', () => {
    const { context } = setup(menu());
    context.SEPARATOR = ' - ';
    const list = (params, path, from) => ({ command: ['tidal_browse', 'items'], params, path, from });
    const artist = list(['type:artist', 'id:5', 'item_id:1'], ['Albums'], ['Apps', 'TIDAL', 'Kevin Morby', 'Albums']);
    assert.equal(context.homeListTitle(artist, 'Albums'), 'Kevin Morby - Albums');
    assert.equal(context.homeListTitle(list(['item_id:2'], ['My Mix'], ['Apps', 'TIDAL', 'My Mix']), 'My Mix'), 'My Mix');
    assert.equal(context.homeListTitle(list(['item_id:1.0'], ['New', 'Albums'], ['Apps', 'TIDAL', 'New', 'Albums']), 'Albums'), 'New - Albums');
    assert.equal(context.homeListTitle(list(['item_id:0.0_AC%2FDC%20live_.1'], ['Search', 'New search', 'Artists'], []), 'Artists'), 'AC/DC live_ - Artists');
    assert.equal(context.homeListTitle(list(['artist_id:5'], undefined, ['Sonic Youth']), 'Sonic Youth'), 'Sonic Youth');
    assert.equal(context.homeRowOrigin({ isHomeList: true, ...artist }, { tidal: 'TIDAL' }), 'Apps \u203a TIDAL \u203a Kevin Morby \u203a Albums');
});

test('a list that only the plugin can find, for now, is not offered', () => {
    const { context } = setup(menu());
    const isTemporary = id => context.isTemporaryList({ command: ['tidal_browse', 'items'], params: ['menu:tidal_browse', 'item_id:' + id] });
    assert.equal(isTemporary('02517e570001.1'), true);
    assert.equal(isTemporary('4af3ca8a.0.2'), false);
    assert.equal(isTemporary('7_Billie%20Eilish.2.0.1'), false);
    assert.equal(isTemporary('1.0.1'), false);
});

test('artist pages of a streaming service can be added, library items cannot', () => {
    const { context } = setup(menu());
    Object.assign(context, { STD_ITEM_ONLINE_ARTIST: 300, STD_ITEM_MAI: 200, TOP_ID_PREFIX: 'top:/', SEARCH_ID_PREFIX: 'search:', PLAY_ACTION: 1, PLAY_ALL_ACTION: 2 });
    const offered = (stdItem, id, command, params) => context.canBeHomeList({ current: { id, stdItem }, tbarActions: [1],
        command: { command, params, itemId: id }, items: [{ type: 'playlist' }] });
    const tidal = stdItem => offered(stdItem, 'item_id:6.0', ['tidal', 'items'], ['menu:tidal', 'item_id:6.0']);
    assert.equal(tidal(undefined), true);
    assert.equal(tidal(300), true);  // Artist
    assert.equal(tidal(302), true);  // Albums, etc. of an artist
    assert.equal(offered(1, 'artist_id:7', ['albums'], ['artist_id:7']), false);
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
