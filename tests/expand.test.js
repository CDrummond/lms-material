'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = name => fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', name),
    'utf8').replace(/\r\n/g, '\n');
const methods = js('browse-page.js').match(/        autoExpand\(\) \{[\s\S]*?(?=\n        playerId\(\))/);
assert.ok(methods, 'autoExpand and autoClick not found');

test('expand opens the named item even if home rows were added before it', () => {
    const timers = [], clicked = [];
    const context = vm.createContext({ queryParams: { expand: ['Apps', 'TIDAL'], open: [] },
        setTimeout: (f, ms) => ms < 1000 && timers.push(f) });
    const view = vm.runInContext('({' + methods[0] + '})', context);
    view.playerId = () => 'player';
    view.top = [{ title: 'My Music' }, { title: 'Apps' }];
    view.items = view.top;

    view.autoExpand(); // browseClick is in a script that is not loaded yet
    assert.equal(timers.length, 1);

    context.DEFERRED_LOADED = true;
    context.browseClick = (v, item, index) => clicked.push([item.title, index]);
    view.items = [{ title: 'New Music', header: true }, { title: 'An album' }].concat(view.top);
    timers[0]();
    assert.deepEqual(clicked, [['Apps', 3]]);
    assert.deepEqual([...context.queryParams.expand], ['TIDAL']);
});

test('expand waits for the player', () => {
    const timers = [], clicked = [];
    const context = vm.createContext({ queryParams: { expand: ['Apps'], open: [] }, DEFERRED_LOADED: true,
        setTimeout: (f, ms) => ms < 1000 && timers.push(f),
        browseClick: (v, item) => clicked.push(item.title) });
    const view = vm.runInContext('({' + methods[0] + '})', context);
    let player = '';
    view.playerId = () => player;
    view.top = view.items = [{ title: 'Apps' }];

    view.autoExpand();
    assert.deepEqual(clicked, []);
    player = 'player';
    timers[0]();
    assert.deepEqual(clicked, ['Apps']);
});

test('a link cannot do more than fetch a list', () => {
    const context = vm.createContext({ BROWSE_ITEMS_PARAMS: [], browseItemBeforeReload: () => undefined, window: {}, queryParams: {} });
    vm.runInContext(js('browse-functions.js').match(/function browseIsLinkCommand[\s\S]*?\n\}\n/)[0] +
        js('browse-functions.js').match(/function browseOpenLink[\s\S]*?\n\}\n/)[0], context);
    for (const [open, isOpened] of [[['tidal', 'items', 'menu:tidal'], true], [['playlist', 'clear'], false], [['tidal', 'playlist', 'play'], false], [['stop'], false]]) {
        let fetched = false;
        context.queryParams.open = open;
        context.browseOpenLink({ fetchItems: () => { fetched = true; } });
        assert.equal(fetched, isOpened, open.join(' '));
    }
});

test('the link of a list names the entries that lead to it, and is read back as such', () => {
    const acdc = { id: 'a', title: 'AC/DC' }, albums = { id: 'b', title: 'Albums & EPs' }, apps = { id: 'top:/apps', title: 'Apps' };
    const list = (current, items) => ({ current, items });
    const view = { top: [apps], history: [list(null, [{ id: 'row', title: 'Apps' }, apps]), list(apps, [acdc])], ...list(acdc, [albums]) };
    const location = { origin: 'http://lms:9000', pathname: '/material/', search: '?player=1&expand=Old&page=queue&layout=desktop' };

    assert.equal(link(location)(view), 'http://lms:9000/material/?player=1&layout=desktop&expand=Apps/AC%2FDC');
    view.history.push(list(view.current, view.items));
    view.current = albums;
    const url = link({ ...location, search: '' })(view);
    assert.equal(url, 'http://lms:9000/material/?expand=Apps/AC%2FDC/Albums%20%26%20EPs');
    assert.deepEqual(expandParam(url), ['Apps', 'AC/DC', 'Albums & EPs']);
});

test('there is no link if a title would not lead to the list', () => {
    const apps = { id: 'top:/apps', title: 'Apps' }, one = { id: '1', title: 'Blue' }, two = { id: '2', title: 'Blue' };
    const open = (current, items, extra) => link({ search: '' })({ top: [apps], history: [{ items: [apps] }, { current: apps, items }], current, ...extra });

    assert.ok(open(one, [one, two]));
    assert.equal(open(two, [one, two]), undefined); // The other one would be opened
    assert.equal(open({ id: '3', title: 'Elsewhere' }, [one]), undefined);
    assert.equal(open({ ...one, type: 'search' }, [one]), undefined);
    assert.equal(open(one, [one], { command: { command: ['one'], params: [], ismore: true, itemId: '1' } }), undefined);
    assert.equal(link({ search: '' })({ top: [apps], history: [], current: null }), undefined);
});

test('a list that its title does not lead to is linked with its command, if that can be used later on', () => {
    const open = (command, params, extra) => link({ origin: '', pathname: '/', search: '?open=old&openTitle=Old&openType=1&player=1' })({
        top: [], history: [{ items: [] }], current: { id: 'x', title: 'A & B' }, headerTitle: 'A & B', command: { command, params, itemId: 'x', ...extra } });

    assert.equal(open(['tidal_info', 'items'], ['menu:1', 'type:track', 'id:49', 'tags:abc', 'features:hi'], { ismore: true }),
        '/?player=1&open=tidal_info/items/menu:1/type:track/id:49&openTitle=A%20%26%20B');
    assert.equal(open(['tidal', 'items'], ['item_id:02517e57.7_AC%2FDC.1']), '/?player=1&open=tidal/items/item_id:7_AC%252FDC.1&openTitle=A%20%26%20B');
    assert.equal(open(['tidal', 'items'], ['item_id:02517e570001.1']), undefined); // Whatever was opened last
    assert.equal(open(['trackinfo', 'items'], ['playlist_index:3']), undefined);
    assert.equal(open(['tidal', 'items'], [], { itemId: 'y' }), undefined); // Of another list
    assert.equal(open(['playlist', 'clear'], []), undefined);
});

function link(location) {
    const code = js('browse-functions.js').match(/function browseLink\(view\) \{[\s\S]*?\n\}\n[\s\S]*?function browseIsMoreList\(list\) \{[\s\S]*?\n\}\n/);
    assert.ok(code, 'browseLink not found');
    const context = vm.createContext({ window: { location }, stripLinkTags: s => s });
    vm.runInContext(code[0] + js('home-lists.js').match(/function (?:isTemporaryList|homeListCommand)\([\s\S]*?\n\}\n/g).join(''), context);
    return context.browseLink;
}

function expandParam(url) {
    const line = js('utils.js').match(/resp\.expand=(kv.*?);/);
    assert.ok(line, 'expand not found');
    return [...vm.runInNewContext(line[1], { kv: ['expand', url.split('expand=')[1]] })];
}
