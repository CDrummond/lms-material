'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = name => fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', name),
    'utf8').replace(/\r\n/g, '\n');

function load(window) {
    const code = js('utils.js').match(/function addBrowserHistoryItem[\s\S]*?function skipToForwardList[\s\S]*?\n\}\n/);
    assert.ok(code, 'addBrowserHistoryItem not found');
    const context = vm.createContext({ window, queryParams: {} });
    vm.runInContext(code[0], context);
    return context;
}

test('a list can be gone forward to until another one is opened', () => {
    const states = [null];
    const window = { mskHistoryLen: 0, mskHistoryPos: 0, history: { pushState: state => states.push(state) } };
    const context = load(window);

    for (let i=0; i<3; ++i) {
        context.addBrowserHistoryItem();
    }
    assert.deepEqual(states.map(s => context.historyStatePos(s)), [0, 1, 2, 3]);

    context.forwardLists[2] = 'Artists';
    context.forwardLists[3] = 'Albums';
    window.mskHistoryPos = 2; // Went back once
    context.addBrowserHistoryItem();
    assert.deepEqual(Object.keys(context.forwardLists), ['2']);
});

test('going forward skips what was gone back on the home screen', () => {
    const steps = [];
    const context = load({ history: { go: n => steps.push(n) } });

    context.skipToForwardList(1); // No list to go to
    assert.deepEqual(steps, []);

    context.forwardLists[9] = 'Artists';
    context.forwardLists[10] = 'Albums';
    context.skipToForwardList(7);
    assert.deepEqual(steps, [2]);

    context.skipToForwardList(10); // Only lists further back
    assert.deepEqual(steps, [2]);
});

test('a change to Favorites leaves unrelated lists available to Forward', () => {
    for (const detailedHomeItems of [['favorites'], []]) {
        const context = load({mskHistoryPos:1});
        context.SECTION_FAVORITES = 2;
        context.SECTION_PODCASTS = 3;
        const home = {current:null}, apps = {current:{section:1}}, favorites = {current:{section:2}};
        Object.assign(context.forwardLists, {
            2: {history:[home], list:apps},
            3: {history:[home, apps], list:{current:{title:'TIDAL'}}},
            4: {history:[home], list:favorites},
            5: {history:[home, favorites], list:{current:{title:'Album'}}}
        });
        const page = js('browse-page.js');
        const refreshList = vm.runInContext('(function ' + page.match(/^        refreshList\(restorePosition\)[\s\S]*?^        }/m)[0] + ')', context);
        const refresh = vm.runInContext('(' + page.match(/'refreshList', (function\(section\)[\s\S]*?\n        })\.bind/)[1] + ')', context);
        refresh.call({isTop:true, $store:{state:{detailedHomeItems}}, refreshList, getHomeExtra() {}}, context.SECTION_FAVORITES);
        assert.deepEqual(Object.keys(context.forwardLists), ['2', '3']);
    }
});

test('on mobile, Forward can leave Now Playing Info for a list', () => {
    const context = loadForward();
    const handler = js('browse-page.js').match(/'browserForward', (function\(pos\)[\s\S]*?\n        })\.bind/);
    const forward = vm.runInContext('(' + handler[1] + ')', context);
    const state = {desktopLayout:false, page:'now-playing'};
    const view = {$store:{state, commit(action, page) { state.page = page; }}, history:[], current:null};
    const album = {title:'Album'};
    context.forwardLists[3] = {history:[{current:null}], list:{current:album}};

    state.activeDialog = 'settings';
    forward.call(view, 3);
    assert.equal(state.page, 'now-playing');
    state.activeDialog = 'info-dialog';
    forward.call(view, 3);
    assert.equal(state.page, 'browse');
    assert.equal(view.current, album);
});

test('going forward keeps the changes of the list that is left', () => {
    const context = loadForward();
    const favorites = {title:'Favorites'}, folder = {title:'Folder'}, home = {current:null};
    const open = history => {
        const view = { history, current:favorites, items:['moved'], $store:{state:{desktopLayout:true}} };
        context.forwardLists[3] = {history:[home, {current:favorites, items:['old']}], list:{current:folder}};
        context.browseGoForward(view, 3);
        assert.equal(view.current, folder);
        assert.deepEqual(Object.keys(context.forwardLists), []);
        return view.history.map(h => h.items);
    };

    assert.deepEqual(open([home]), [undefined, ['moved']]);
    assert.deepEqual(open([]), [undefined, ['old']]); // Was not left from there
});

function loadForward() {
    const code = js('browse-functions.js').match(/function browseGoForward[\s\S]*?\n\}\n/);
    assert.ok(code, 'browseGoForward not found');
    const context = vm.createContext({ bus: { $emit() {} }, forwardLists: {},
        browseSnapshot: view => ({current:view.current, items:view.items}),
        browseRestore: (view, list) => { view.current = list.current; },
        browseRestoreScroll() {} });
    vm.runInContext(code[0], context);
    return context;
}
