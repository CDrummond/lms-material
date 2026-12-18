'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const ADD = 3, PLAY = 0, ADD_ALL = 4, PLAY_ALL = 2;
const ALBUM = { id: 'tidal.0' };

test('the buttons of an album\'s "More" play the album', () => {
    assert.deepEqual(click(PLAY_ALL, { ismore: true }, [ADD, PLAY]), [[PLAY, ALBUM]]);
    assert.deepEqual(click(ADD_ALL, { ismore: true }, [ADD, PLAY]), [[ADD, ALBUM]]);
});

test('the buttons of other lists play what is listed', () => {
    assert.deepEqual(click(PLAY_ALL, {}, [ADD, PLAY]), [[PLAY_ALL, 'items']]);
    assert.deepEqual(click(PLAY_ALL, { ismore: true }, [ADD_ALL, PLAY_ALL]), [[PLAY_ALL, 'items']]);
});

function click(act, command, tbarActions) {
    const done = [];
    const view = { $store: { state: {} }, current: ALBUM, items: 'items', command, tbarActions,
        itemAction: (act, item) => done.push([act, item]) };
    itemAction((view, items, act) => done.push([act, items]))(view, act, ALBUM);
    return done;
}

function itemAction(browseDoList) {
    const file = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'browse-functions.js');
    const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
    const start = source.indexOf('function browseItemAction(');
    const code = source.substring(start, source.indexOf('\n}', start) + 2);
    const actions = [...new Set(code.match(/\b[A-Z][A-Z_]+_ACTION\b/g))].map((name, i) => [name, 100 + i]);
    const context = vm.createContext({ ...Object.fromEntries(actions), ADD_ACTION: ADD, PLAY_ACTION: PLAY, ADD_ALL_ACTION: ADD_ALL,
        PLAY_ALL_ACTION: PLAY_ALL, SEARCH_SHORTCUT: 's', SEARCH_ID: 'search', FILTER_PREFIX: 'filter:', RANDOM_MIX_ID: 'mix', TOP_MYMUSIC_ID: 'my',
        canPlayListFromItem: () => false, browseDoList, bus: { $emit() {} }, i18n: s => s });
    vm.runInContext(code, context);
    return context.browseItemAction;
}
