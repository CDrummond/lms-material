// Run with: node --test tests/*.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const html = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html');

test('the page follows the finger, and is gone at the end', () => {
    const t = load(2);
    t.drag(200);
    assert.equal(t.page.style.transform, 'translateX(180px)');
    assert.equal(t.parent.children.length, 2);
    assert.equal(t.parent.children[1].name, 'page 1');
    assert.equal(t.view.history.length, 2);
    t.touch('touchend');
    t.finish();
    assert.equal(t.view.history.length, 1);
    assert.equal(t.parent.children.length, 2); // Until the real page has been drawn
    t.draw();
    assertClean(t);
    assert.equal(t.slides(), 2); // Those that opened the pages
});

test('repeatedly, until home', () => {
    const t = load(3);
    for (const depth of [2, 1, 0]) {
        t.swipe();
        assert.equal(t.view.history.length, depth);
        assert.equal(t.copies().length, depth); // Not those that can no longer be reached
        assertClean(t);
    }
    assert.equal(t.drag(200), false);
    assert.equal(t.view.history.length, 0);
});

test('again before the page has settled', () => {
    const t = load(3);
    t.drag(200);
    t.touch('touchend');
    t.drag(200);
    assert.equal(t.view.history.length, 2);
    t.touch('touchend');
    t.settle();
    assert.equal(t.view.history.length, 1);
    assertClean(t);
});

test('goes back once let go if it is not known what the previous page looks like', () => {
    for (const change of [t => { t.copies().length = 0; }, t => { t.view.history[1].needsRefresh = true; }, t => { t.view.history[1].items[0].title = 'Changed'; },
                          t => { t.state.darkUi = false; }, t => { t.context.innerWidth = 844; }]) {
        const t = load(2);
        change(t);
        assert.equal(t.drag(300), true);
        assert.equal(t.parent.children.length, 1);
        assert.equal(t.view.history.length, 2);
        t.touch('touchend');
        assert.equal(t.view.history.length, 1);
        assert.equal(t.slides(), 3);
    }
    const t = load(2);
    t.copies().length = 0;
    t.drag(80);
    t.touch('touchend');
    assert.equal(t.view.history.length, 2);
});

test('goes back once let go if the previous page can not be shown', () => {
    const t = load(2);
    const show = t.context.pageSlideShow;
    t.context.pageSlideShow = (...args) => { show(...args); throw new Error('test'); };
    t.drag(300);
    assertClean(t);
    t.touch('touchend');
    t.context.pageSlideShow = show;
    assert.equal(t.view.history.length, 1);
});

test('what cancels it', () => {
    const cancels = (x, end) => {
        const t = load(2);
        t.drag(x);
        assert.equal(t.parent.children.length, 2);
        end(t);
        t.settle();
        assert.equal(t.view.history.length, 2);
        assertClean(t);
        t.swipe(); // Still possible
        assert.equal(t.view.history.length, 1);
        assertClean(t);
    };
    cancels(80, t => { t.time += 200; t.touch('touchend'); });
    cancels(300, t => t.touch('touchcancel'));
    cancels(300, t => t.touch('touchstart', 200, 2)); // Second finger
    cancels(300, t => t.events.menuOpen());
    cancels(300, t => t.events.visibilitychange());
});

test('interrupted by another page', () => {
    const t = load(2);
    t.drag(300);
    t.open('page 3');
    t.events.windowWidthChanged();
    assert.equal(t.view.history.length, 3);
    assertClean(t);
    const t2 = load(2);
    t2.drag(300);
    t2.state.page = 'queue';
    t2.events.pageChanged();
    t2.context.npCardPageChanged({ $store: t2.view.$store, info: { show: true } }, 'queue', 'browse');
    assert.equal(t2.view.history.length, 2);
    assertClean(t2);
});

test('from the back button this is only a tap on that', () => {
    for (const levels of [1, 2]) {
        const t = load(levels);
        t.touched = t.backButton;
        t.drag(200);
        t.touch('touchend');
        assert.equal(t.view.history.length, levels-1);
    }
});

test('not from the navigation buttons, as these are for the other pages', () => {
    const t = load(2);
    t.touched.inside = '#nav-bar';
    assert.equal(t.drag(300, 35), false); // Nor to another page, this close to the edge
    t.touch('touchend');
    t.settle();
    assert.equal(t.view.history.length, 2);
    assertClean(t);
});

test('not from other controls, or rows that can scroll back', () => {
    const drags = change => {
        const t = load(2);
        change(t);
        return t.drag(200);
    };
    assert.equal(drags(() => {}), true);
    assert.equal(drags(t => { t.touched.inside = '.v-btn'; }), false);
    assert.equal(drags(t => { t.touched.inside = 'input'; }), false);
    assert.equal(drags(t => Object.assign(t.touched, { scrollWidth: 900, scrollLeft: 40 })), false);
    assert.equal(drags(t => Object.assign(t.touched, { scrollWidth: 900, scrollLeft: 0 })), true);
    assert.equal(drags(t => { t.view.selection.add(1); }), false);
    assert.equal(drags(t => { t.view.dragActive = true; }), false);
    assert.equal(drags(t => { t.state.openDialogs.push('sleep'); }), false);
});

test('nothing on home, if turned off, in the desktop layout, or with less motion', () => {
    const ignored = (t, change) => {
        change(t);
        assert.equal(t.drag(300), false); // So Vuetify opens the player drawer
        assert.deepEqual(t.others, ['touchstart', 'touchmove', 'touchmove', 'touchmove']);
        t.touch('touchend');
        assertClean(t);
        return t.view.history.length;
    };
    assert.equal(ignored(load(0), () => {}), 0);
    assert.equal(ignored(load(2), t => { t.state.pageAnimations = false; }), 2);
    assert.equal(ignored(load(2), t => { t.state.desktopLayout = true; }), 2);
    assert.equal(ignored(load(2), t => { t.context.reducedMotion = true; }), 2);
});

test('going back in any other way always works', () => {
    const goesBack = (levels, depth, before, after = () => {}) => {
        // The Android app has dontTrapBack set, and calls navigateBack() instead
        for (const back of [t => t.popstate(), t => t.app.handleEsc(), t => t.context.navigateBack()]) {
            const t = load(levels);
            before(t);
            back(t);
            after(t);
            t.settle();
            assert.equal(t.view.history.length, depth);
            vm.runInContext('pageSlideStop()', t.context); // As this slides
            assertClean(t);
        }
    };
    goesBack(3, 1, t => t.swipe());
    goesBack(3, 1, t => { t.drag(300); t.touch('touchend'); }); // Before the page has settled
    // Android cancels the touch, and then goes back itself, if it uses this for its own swipe
    for (const from of [2, 45]) {
        for (const change of [() => {}, t => { t.copies().length = 0; }]) { // Also if nothing follows the finger
            for (const move of [t => t.touch('touchmove', from+5), t => t.drag(from+30, from), t => t.drag(300, from)]) {
                const start = t => { change(t); t.touch('touchstart', from); move(t); };
                goesBack(3, 2, t => { start(t); t.touch('touchcancel'); });
                goesBack(3, 2, t => { start(t); t.touch('touchcancel'); t.settle(); });
                goesBack(3, 2, start, t => t.touch('touchcancel')); // The other way round
                goesBack(3, 2, start, t => { t.touch('touchmove', 320); t.touch('touchend'); });
            }
        }
    }
});

test('on iOS only in an app, as browsers have their own', () => {
    const mskNative = { postMessage() {} };
    for (const [webkit, moves] of [[undefined, false], [{}, false], [{ messageHandlers: {} }, false], [{ messageHandlers: { mskNative } }, true]]) {
        const t = load(2, { IS_IOS: true, webkit });
        assert.equal(t.copies().filter(copy => copy).length, moves ? 2 : 0);
        assert.equal(t.drag(300), moves);
        assert.deepEqual(t.others.slice(0, 2), moves ? ['touchstart', 'touchcancel'] : ['touchstart', 'touchmove']);
        t.touch('touchend');
        t.settle();
        assert.equal(t.view.history.length, moves ? 1 : 2);
        assertClean(t);
        t.popstate();
        assert.equal(t.view.history.length, moves ? 0 : 1);
    }
});

function assertClean(t) {
    assert.deepEqual(t.parent.children, [t.page]);
    assert.equal(t.parent.classes.size, 0);
    assert.ok(!t.page.style.transform && !t.page.style.zIndex);
    assert.equal(vm.runInContext('npCard', t.context), undefined);
    assert.equal(vm.runInContext('pageSlide', t.context), undefined);
}

// Run the actual code, with just enough of a browser for it. Opens this many pages from home.
function load(levels, options = {}) {
    const frames = [], ticks = [], t = { events: {}, others: [], time: 0, now: 5000 };
    const makeElem = more => {
        const elem = Object.assign({ style: { setProperty() {} }, listeners: [], anims: [], children: [], classes: new Set(), classList: { contains: () => false }, parentElement: null,
                                     scrollWidth: 0, clientWidth: 0, scrollHeight: 0, clientHeight: 0, scrollLeft: 0 }, more);
        elem.addEventListener = (type, f) => { elem.listeners.push([type, f]); };
        elem.removeEventListener = (type, f) => { elem.listeners = elem.listeners.filter(l => l[0] != type || l[1] != f); };
        elem.dispatchEvent = event => {
            let stopped = false;
            event.stopPropagation = () => { stopped = true; };
            elem.listeners.filter(([type]) => type == event.type).forEach(([, f]) => f(event));
            if (!stopped) {
                t.others.push(event.type);
            }
        };
        elem.closest = selectors => elem.inside && selectors.split(', ').includes(elem.inside) ? elem : null;
        elem.querySelectorAll = () => [];
        elem.cloneNode = () => makeElem({ name: elem.name, parentNode: elem.parentNode });
        elem.remove = () => { t.parent.children = t.parent.children.filter(c => c != elem); };
        elem.animate = (frames, { duration }) => {
            const anim = { duration, play() {}, pause() {}, cancel() {} };
            elem.anims.push(anim);
            return anim;
        };
        return elem;
    };
    t.parent = makeElem();
    t.parent.classList = { add: c => t.parent.classes.add(c), remove: (...c) => c.forEach(i => t.parent.classes.delete(i)) };
    t.parent.appendChild = elem => { t.parent.children.push(elem); };
    t.page = makeElem({ name: 'page 0', parentNode: t.parent });
    t.parent.children.push(t.page);
    t.touched = makeElem();
    t.backButton = makeElem({ inside: '.v-btn' });

    const state = t.state = { pageAnimations: true, desktopLayout: false, darkUi: true, page: 'browse', openDialogs: [], visibleMenus: new Set(), detailedHomeItems: [] };
    const top = [{ id: 'page 0', title: 'Home' }];
    const view = t.view = { $store: { state }, pageElement: t.page, scrollElement: {}, history: [], historyDepth: 0, current: null, grid: {}, items: top, top, selection: new Set(),
                            $nextTick: f => { ticks.push(f); }, setLayoutAction() {}, nextReqId() {}, refreshList() {}, setBgndCover() {}, filterJumplist() {}, layoutGrid() {},
                            goBack: () => t.run('browseGoBack(view)') };
    const context = t.context = vm.createContext({ view, reducedMotion: false, innerWidth: 390, innerHeight: 844, IS_IOS: false, IS_MOBILE: true, MBAR_REP_NAV: 3, SEARCH_ID: 'search',
        GRID_MIN_HEIGHT: 0, GRID_STANDARD: 0, VLIB_ACTION: 1, USE_LIST_ACTION: 2, USE_GRID_ACTION: 3, USE_ALT_GRID_ACTION: 4, NP_INFO: 'info', NP_EXPANDED: 'expanded',
        Date: { now: () => t.now }, Event: class { constructor(type) { this.type = type; } }, requestAnimationFrame: f => { frames.push(f); },
        setTimeout: () => 1, clearTimeout() {}, addBrowserHistoryItem() {}, browseFetchHome() {}, setScrollTop() {}, getSelection: () => ({ isCollapsed: true }),
        getComputedStyle: () => ({ overflowX: 'auto', overflowY: 'auto', getPropertyValue: () => '' }), ...options });
    context.window = context;
    context.matchMedia = () => ({ matches: context.reducedMotion });
    context.document = { hidden: false, documentElement: makeElem({ style: { getPropertyValue: () => '' } }), activeElement: { matches: () => false }, getElementById: () => null,
                         elementFromPoint: () => t.touched, addEventListener: (name, f) => { on(name, f); } };
    const on = (names, f) => [].concat(names).forEach(name => { const other = t.events[name]; t.events[name] = event => { other && other(event); f(event); }; });
    context.bus = { $store: view.$store, $on: on, $emit: name => t.events[name] && t.events[name]() };
    context.Vue = { directive: (name, d) => { context.Vue[name] = d; } };

    const read = file => fs.readFileSync(path.join(html, file), 'utf8').replace(/\r\n/g, '\n');
    const functions = read('js/browse-functions.js'), main = read('js/main.js');
    const code = ['browseAddHistory', 'browseGoHome', 'browseGoBack', 'browseSnapshot', 'browseRestore', 'browseRestoreScroll'].map(name => functions.match(new RegExp('^function ' + name + '\\([\\s\\S]*?\\n\\}$', 'm'))[0]);
    const checkDepth = read('js/browse-page.js').match(/^        (checkDepth\(\) \{[\s\S]*?\n        \}),$/m)[1];
    vm.runInContext([read('js/utils.js').match(/^function getTouchPos[\s\S]*?^}/m)[0], read('js/page-slide.js'), read('js/page-zoom.js'), read('js/nowplaying-card.js'),
                     read('lib/longpress.js'), read('js/utils-deferred.js').match(/^function navigateBack[\s\S]*?^}/m)[0], 'Object.assign(view, {' + checkDepth + '})', ...code].join('\n'), context);
    t.app = context.app = vm.runInContext('({' + main.match(/^        canSwipeFrom\(pos\)[\s\S]*?(?=^        swipe\()/m)[0] + main.match(/^        handleEsc\(\)[\s\S]*?^        }/m)[0] + '})', context);
    t.app.$store = view.$store;
    vm.runInContext(read('js/utils.js').match(/^function historyStatePos[\s\S]*?^}/m)[0], context);
    context.forwardLists = {};
    const popstate = vm.runInContext('(' + main.match(/'popstate', (function[\s\S]*?\n            \})/)[1] + ')', context);
    t.popstate = () => popstate({ state: { pos: 0 }, preventDefault() {} });
    on('esc', () => t.app.handleEsc());
    on('escPressed', () => view.goBack()); // As browse does
    context.Vue.longpress.bind(t.backButton, { value: () => view.goBack(), arg: 'stop', modifiers: {} }, {});

    t.run = code => vm.runInContext(code + '; view.checkDepth()', context);
    t.copies = () => vm.runInContext('pageBackCopies', context);
    t.slides = () => t.page.anims.filter(a => 450 == a.duration).length;
    t.draw = () => { while (ticks.length + frames.length) { ticks.splice(0).concat(frames.splice(0)).forEach(f => f()); } };
    t.finish = () => {
        const card = vm.runInContext('npCard', context);
        if (undefined != card && card.anims.length) {
            card.anims[0].onfinish();
        }
    };
    t.settle = () => {
        t.finish();
        t.draw();
    };
    t.open = name => {
        t.run('browseAddHistory(view); view.current = { id: "' + name + '" }; view.items = [{ id: "' + name + '", title: "' + name + '" }]');
        t.draw();
        t.page.name = name;
    };
    let x = 0;
    t.touch = (type, to = x, fingers = 1) => {
        let prevented = false;
        x = to;
        const point = { clientX: x, clientY: 400 };
        const event = { type, target: t.touched, touches: 'touchend' == type || 'touchcancel' == type ? [] : Array(fingers).fill(point), changedTouches: [point],
                        cancelable: true, timeStamp: t.time, preventDefault() { prevented = true; } };
        t.time += 20;
        if ('touchstart' == type) {
            event.stopPropagation = () => {};
            t.events.touchstart(event);
        }
        t.touched.dispatchEvent(event);
        return prevented;
    };
    // Returns true if the page is moved
    t.drag = (to, from = 10) => {
        t.others = [];
        t.touch('touchstart', from);
        return [from+10, Math.min(to, 60), to].map(x => t.touch('touchmove', x)).pop();
    };
    t.swipe = () => { t.drag(300); t.touch('touchend'); t.settle(); };
    for (let i = 1; i <= levels; i++) {
        t.open('page ' + i);
        vm.runInContext('pageSlideStop()', context);
    }
    return t;
}
