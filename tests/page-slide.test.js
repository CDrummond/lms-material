// Run with: node --test tests/*.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

test('opening a page moves it over a copy of the previous one', () => {
    const { parent, page, open } = load();
    open();
    const copy = parent.children[1];
    assert.equal(copy.lists[0].scrollTop, 300);
    assert.equal(copy.properties['--image-grid-factor'], '2');
    assert.equal(copy.inert, true);
    assert.equal(page.style.zIndex, 1);
    assert.deepEqual(page.anims[0].path, ['translateX(100%)', 'translateX(0)']);
    assert.deepEqual(copy.anims[0].path, ['translateX(0)', 'translateX(-28%)']);
});

test('going back moves a copy of the page away', () => {
    const { parent, page, run } = load(2);
    run('browseGoBack(view)');
    const copy = parent.children[1];
    assert.equal(copy.style.zIndex, 1);
    assert.deepEqual(copy.anims[0].path, ['translateX(0)', 'translateX(100%)']);
    assert.deepEqual(page.anims[0].path, ['translateX(-28%)', 'translateX(0)']);
});

test('it moves once the new page has been drawn, and leaves nothing behind', () => {
    const { parent, page, open, frame } = load();
    open();
    frame();
    assert.equal(page.anims[0].state, 'paused');
    frame();
    assert.equal(page.anims[0].state, 'running');
    page.anims[0].onfinish();
    assertClean(parent, page);
});

test('the page is shown at once if this fails', () => {
    for (const name of ['pageSlideCopy', 'pageSlideShow', 'pageSlideScroll', 'pageZoomTurn', 'pageZoomStart']) {
        const { context, parent, page, open, frame } = load();
        const real = context[name];
        context[name] = (...args) => { real(...args); throw new Error('test'); };
        open();
        frame();
        frame();
        assert.deepEqual(parent.children, [page], name);
        assert.equal(parent.classes.size, 0);
        assert.ok(!page.style.zIndex && !context.pageSlide);
        assert.ok(page.anims.every(anim => 'cancelled' == anim.state));
    }
});

test('the copy is removed if an animation can not be cancelled', () => {
    const { context, parent, page, open } = load();
    open();
    page.anims[0].cancel = () => { throw new Error('test'); };
    context.pageSlideStop();
    assert.deepEqual(parent.children, [page]);
    assert.ok(0 == parent.classes.size && !page.style.zIndex && !context.pageSlide);
});

test('a newer slide replaces one that moves', () => {
    const { parent, page, open, frame } = load();
    open();
    frame();
    frame();
    const [first, copy] = [page.anims[0], parent.children[1]];
    open();
    assert.equal(first.state, 'cancelled');
    assert.equal(parent.children.length, 2);
    assert.notEqual(parent.children[1], copy);
    first.onfinish(); // Too late
    assert.equal(parent.children.length, 2);
});

test('going home to open something from there is one slide, from the page that was shown', () => {
    const { parent, page, view, run, open, frame } = load(3);
    run('browseGoHome(view)');
    const copy = parent.children[1];
    view.fetchingItem = 'radio';
    frame();
    frame();
    assert.equal(page.anims[0].state, 'paused');
    view.fetchingItem = undefined;
    open();
    frame();
    frame();
    assert.deepEqual(parent.children, [page, copy]);
    assert.equal(page.anims[0].state, 'cancelled');
    assert.equal(page.anims[1].state, 'running');
    assert.deepEqual(page.anims[1].path, ['translateX(100%)', 'translateX(0)']);
});

test('a page without contents waits for them, but not for long', () => {
    const { context, parent, page, view, open, frame } = load();
    view.fetchingItem = 'mymusic';
    open();
    frame();
    frame();
    frame();
    assert.equal(page.anims[0].state, 'paused');
    context.now += 1000;
    frame();
    assertClean(parent, page);
});

test('a page that is cleared before its contents are requested slides once they are here', () => {
    const { parent, page, view, run, frame } = load(2);
    view.current = { id: 'genres' };
    run('browseAddHistory(view); view.items = []; view.fetchingItem = { id: "genre" }');
    const copy = parent.children[1]; // Taken before the list is empty
    frame();
    frame();
    assert.equal(page.anims[0].state, 'paused');
    run('view.fetchingItem = undefined; view.current = { id: "genre" }');
    frame();
    assert.deepEqual(parent.children, [page, copy]);
    assert.equal(page.anims.length, 1);
    assert.equal(page.anims[0].state, 'running');
});

test('something opened from home that takes too long does not slide over home', () => {
    const { context, parent, page, view, run, open, frame } = load(3);
    run('browseGoHome(view)');
    Object.assign(view, { fetchingItem: 'radio', reqId: 7 });
    frame();
    context.now += 1000;
    frame();
    assertClean(parent, page);
    view.fetchingItem = undefined;
    open();
    assert.equal(parent.children.length, 1);
    open(); // Only that one
    assert.equal(parent.children.length, 2);
});

test('an empty response that returns to the same page does not slide', () => {
    const { parent, view, run } = load(1);
    view.current = { id: 'a' };
    run('browseAddHistory(view); browseHandleNextWindow(view, { nextWindow: "refresh" }, {}, {}, false, true)');
    assert.equal(view.history.length, 1);
    assert.equal(parent.children.length, 1);
});

test('what ends a slide', () => {
    for (const event of ['pageChanged', 'layoutChanged', 'windowWidthChanged', 'visibilitychange']) {
        const { context, parent, page, open } = load();
        open();
        context.events[event]();
        assertClean(parent, page);
    }
});

test('only slide if enabled, and shown', () => {
    const slides = change => {
        const { context, parent, page, view, open } = load();
        change(view.$store.state, page, context);
        open();
        return parent.children.length > 1;
    };
    assert.equal(slides(() => {}), true);
    assert.equal(slides(state => { state.pageAnimations = false; }), false);
    assert.equal(slides(state => { state.page = 'queue'; }), false);
    assert.equal(slides((state, page, context) => { context.events.pageChanged(); }), false);
    assert.equal(slides((state, page) => { page.animate = undefined; }), false);
    assert.equal(slides((state, page, context) => { context.reducedMotion = true; }), false);
    assert.equal(slides((state, page, context) => { context.window.pageSlideBrowse = undefined; }), false); // Not loaded yet
});

test('in the desktop layout browse is always shown, unless now playing is above it', () => {
    const slides = (change = () => {}) => {
        const t = load();
        t.view.$store.state.desktopLayout = true;
        t.view.$store.state.page = 'queue'; // Of the mobile layout
        change(t.view, t.context);
        t.open();
        return t.parent.children.length > 1;
    };
    assert.equal(slides(), true);
    assert.equal(slides(view => { view.prevPage = 'queue'; }), true); // Can be seen next to it
    assert.equal(slides(view => { view.nowPlayingExpanded = true; }), false);
    assert.equal(slides(view => { view.maiShown = true; }), false);
    assert.equal(slides((view, context) => { context.npCard = {}; }), false);
    assert.equal(slides(view => { view.$store.state.pageAnimations = false; }), false);
});

test('only slide from what was shown before', () => {
    const slides = (depth, code, more, searchField) => {
        const { context, parent, view, run } = load(depth);
        context.searchField = searchField;
        run(code, Object.assign(view, more));
        return parent.children.length > 1;
    };
    const open = item => 'browseAddHistory(view); Object.assign(view, ' + JSON.stringify(item) + ')';
    assert.equal(slides(0, open({ current: { id: 'search' } })), false);
    assert.equal(slides(1, 'browseGoBack(view)', {}, {}), false);
    assert.equal(slides(1, open({ current: { id: 'album' } })), true);
    assert.equal(slides(1, open({ current: { id: 'album' }, prevPage: 'queue' })), false);
    assert.equal(slides(1, open({ current: { id: 'album' }, prevPage: 'browse' })), true);
    assert.equal(slides(1, 'browseGoBack(view)', { prevPage: 'browse' }), true);
    assert.equal(slides(2, 'browseGoHome(view, false)'), false); // Something else follows
});

test('a click whilst the pages move only goes back', () => {
    const { context, parent, page, open } = load();
    const click = (target, hit) => {
        context.hit = { closest: selector => '#back-button' == selector && hit };
        context.emitted = [];
        open();
        parent.click({ target, currentTarget: parent });
        return context.emitted.length;
    };
    assert.equal(click(parent, true), 1);
    assertClean(parent, page);
    assert.equal(click(parent, null), 0);
    assertClean(parent, page);
    assert.equal(click(page, true), 0); // The one that opened the page
    assert.equal(parent.children.length, 2);
});

test('the copy can not be taken for the page, and does not load images', () => {
    const { parent, page, open } = load();
    page.images = [{ naturalWidth: 100, loading: 'lazy' }, { naturalWidth: 0, loading: 'lazy' }];
    open();
    const copy = parent.children[1];
    assert.deepEqual(copy.images, [{ loading: 'eager', decoding: 'sync' }, { loading: 'lazy', decoding: 'sync' }]); // As it was when copied
    assert.deepEqual(page.images.map(i => i.loading), ['lazy', 'lazy']);
    assert.equal(copy.button.id, undefined);
    assert.equal(page.button.id, 'tbar-actions1');
});

function assertClean(parent, page) {
    assert.deepEqual(parent.children, [page]);
    assert.equal(parent.classes.size, 0);
    assert.equal(page.style.zIndex, '');
    assert.equal(page.anims[0].state, 'cancelled');
}

// Run the actual code, with just enough of a browser for it
function load(depth = 0) {
    const frames = [], parent = { children: [], classes: new Set() };
    parent.classList = { add: c => parent.classes.add(c), remove: c => parent.classes.delete(c) };
    parent.appendChild = child => { child.parentNode = parent; parent.children = parent.children.filter(c => c != child).concat(child); };
    parent.addEventListener = (name, f) => { parent[name] = f; };
    parent.removeEventListener = name => { parent[name] = undefined; };

    const makePage = (scrollTop, images) => {
        const page = { anims: [], properties: {}, lists: [{ scrollTop, scrollLeft: 0 }], images, button: { id: 'tbar-actions1' } };
        page.button.removeAttribute = () => { page.button.id = undefined; };
        page.style = { setProperty: (name, value) => { page.properties[name] = value; } };
        page.querySelectorAll = selector => 'img' == selector ? page.images : selector.startsWith('[id') ? [page.button] : page.lists;
        page.cloneNode = () => makePage(0, page.images.map(i => ({ loading: i.loading })));
        page.remove = () => { parent.children = parent.children.filter(c => c != page); };
        page.animate = keyframes => {
            const anim = { path: Array.from(keyframes, k => k.transform), state: 'running' };
            anim.pause = () => { anim.state = 'paused'; };
            anim.play = () => { anim.state = 'running'; };
            anim.cancel = () => { anim.state = 'cancelled'; };
            page.anims.push(anim);
            return anim;
        };
        return page;
    };
    const page = makePage(300, []);
    parent.appendChild(page);

    const view = { $store: { state: { pageAnimations: true, desktopLayout: false, page: 'browse', detailedHomeItems: [] }, commit() {} },
                   pageElement: page, scrollElement: page.lists[0], history: Array.from({ length: depth }, () => ({ grid: {}, items: [] })), items: [], top: [], historyDepth: depth,
                   current: null, grid: {}, $nextTick() {}, setLayoutAction() {}, refreshList() {}, nextReqId() {} };
    const context = vm.createContext({
        view, events: {}, now: 0, reducedMotion: false, SEARCH_ID: 'search', IS_IOS: false, GRID_MIN_HEIGHT: 0, GRID_STANDARD: 0, GRID_TOP: 0,
        VLIB_ACTION: 1, USE_LIST_ACTION: 2, USE_GRID_ACTION: 3, USE_ALT_GRID_ACTION: 4, NP_INFO: 'np-info', NP_EXPANDED: 'np-expanded', IS_MOBILE: true,
        getComputedStyle: () => ({ getPropertyValue: name => '--image-grid-factor' == name ? '2' : '' }),
        requestAnimationFrame: f => { frames.push(f); }, setTimeout: () => 1, clearTimeout() {}, addBrowserHistoryItem() {}, browseFetchHome() {} });
    context.document = { hidden: false, addEventListener: (name, f) => { context.events[name] = f; }, elementFromPoint: () => context.hit,
                         getElementById: () => context.searchField || null,
                         documentElement: {} };
    context.Date = { now: () => context.now };
    context.bus = { $on: (names, f) => [].concat(names).forEach(name => { context.events[name] = f; }), $emit: name => (context.emitted || []).push(name) };
    context.window = context;
    context.matchMedia = () => ({ matches: context.reducedMotion });

    const read = file => fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const functions = read('browse-functions.js');
    const code = ['browseAddHistory', 'browseGoHome', 'browseGoBack', 'browseSnapshot', 'browseRestore', 'browseRestoreScroll', 'browseHandleNextWindow']
        .map(name => functions.match(new RegExp('^function ' + name + '\\([\\s\\S]*?\\n\\}$', 'm'))[0]);
    const checkDepth = read('browse-page.js').match(/^        (checkDepth\(\) \{[\s\S]*?\n        \}),$/m)[1];
    vm.runInContext([read('page-slide.js'), read('page-zoom.js'), 'Object.assign(view, {' + checkDepth + '})', ...code].join('\n'), context);
    // Vue calls the watchers after all that the code does, and before it updates the page
    const run = code => vm.runInContext(code + '; view.checkDepth(); view.checkDepth()', context);
    return { context, parent, page, view, run, open: () => run('browseAddHistory(view); view.current = { id: "album" }'),
             frame: () => { frames.splice(0).forEach(f => f()); } };
}
