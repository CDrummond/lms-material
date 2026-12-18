// Run with: node --test tests/*.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

test('a page grows from the cover that was tapped', () => {
    const t = load();
    t.open('b');
    assert.equal(t.moves(), 'zoom');
    const [cover] = t.covers();
    assert.deepEqual([cover.src, cover.style.left, cover.style.top, cover.style.width], ['b', '200px', '300px', '150px']);
    assert.equal(t.copy().images[1].style.visibility, 'hidden'); // As it is the one that grows
    const card = t.page.anims.at(-2).frames;
    assert.match(card[0].transform, /^translate\(200px,.* scale\(0\.375\)$/);
    assert.match(card.at(-1).transform, /^translate\(0px,0px\) scale\(1\)$/);
});

test('going back shrinks it into that cover, wherever that is now', () => {
    const t = load();
    t.open('b');
    t.finish();
    t.contents(['a', 0, 500], ['b', 0, 200], ['c', 200, 200]);
    t.back();
    assert.equal(t.moves(), 'zoom');
    assert.equal(t.covers()[0].style.top, '200px');
    assert.equal(t.page.images[1].style.visibility, 'hidden');
    assert.match(t.covers()[0].anims[0].frames.at(-1).transform, /^translate\(0px,0px\) scale\(1\)$/);
    t.finish();
    assertClean(t);
});

test('of covers with the same image, the nearest to where it was is used', () => {
    const t = load();
    t.contents(['b', 0, 100], ['b', 200, 300], ['b', 0, 500]);
    t.open(1);
    t.finish();
    t.contents(['b', 0, 90], ['b', 200, 290], ['b', 0, 490]);
    t.back();
    assert.equal(t.covers()[0].style.top, '290px');
});

test('it opens in about 480 ms, and closes in 400', () => {
    const t = load();
    t.open('b');
    const opening = t.duration();
    assert.ok(opening>=460 && opening<=501, opening); // Depends on how much it grows
    t.finish();
    t.back();
    assert.ok(t.duration()>=380 && t.duration()<=416, t.duration());
});

test('back whilst it opens turns it round where it is', () => {
    const t = load();
    t.open('b');
    t.page.anims.at(-2).currentTime = 100;
    const width = scale(t.page.anims.at(-2).frames[6]);
    t.run('browseGoBack(view)');
    assert.equal(scale(t.copy().style), width); // At once, and not only when the page has been drawn
    t.frame();
    t.frame();
    assert.equal(t.moves(), 'zoom');
    assert.equal(scale(t.copy().anims.at(-2).frames[0]), width);
    assert.equal(t.covers().length, 1);
    assert.equal(t.page.images[1].style.visibility, 'hidden'); // The one on the page now, and not that of the copy
    t.finish();
    assertClean(t);
});

test('what ends it', () => {
    for (const event of ['pageChanged', 'layoutChanged', 'windowWidthChanged', 'visibilitychange']) {
        const t = load();
        t.open('b');
        t.context.events[event]();
        assertClean(t);
    }
});

test('slide if there is no cover to open it from', () => {
    const opens = (what, change) => {
        const t = load();
        if (change) {
            change(t);
        }
        t.open(what);
        return t.moves();
    };
    assert.equal(opens('b'), 'zoom');
    assert.equal(opens(undefined), 'slide'); // List item, icon, round image, or a button
    assert.equal(opens('b', t => { t.page.images[1].naturalWidth = 0; }), 'slide');
    assert.equal(opens('b', t => { t.page.images[1].rect.top = 790; }), 'slide');
    assert.equal(opens('b', t => { t.context.innerWidth = 900; }), 'slide'); // Landscape
    assert.equal(opens('b', t => { t.beforeOpen = () => { t.page.images[1].src = 'z'; }; }), 'slide'); // Used for something else by now
});

test('slide back if the cover can not be used', () => {
    const goesBack = change => {
        const t = load();
        t.open('b');
        t.finish();
        change(t);
        t.back();
        const moves = t.moves();
        t.finish();
        assertClean(t);
        return moves;
    };
    assert.equal(goesBack(() => {}), 'zoom');
    assert.equal(goesBack(t => t.contents(['a', 0, 300])), 'slide');
    assert.equal(goesBack(t => t.contents(['b', 0, 790])), 'slide'); // Scrolled out of view
    assert.equal(goesBack(t => t.contents(['b', 0, -100])), 'slide');
    assert.equal(goesBack(t => t.contents(['b', 450, 300])), 'slide'); // In a row
    assert.equal(goesBack(t => { t.page.images[1].naturalWidth = 0; }), 'slide');
    assert.equal(goesBack(t => { t.page.images[1].copyWidth = 0; }), 'zoom');
    assert.equal(goesBack(t => { Object.assign(t.page.images[1], { naturalWidth: 0, copyWidth: 300 }); }), 'zoom'); // Either is enough
});

test('only go back to the cover of that page', () => {
    const t = load();
    t.open('b');
    t.finish();
    t.open(undefined);
    t.finish();
    t.back();
    assert.equal(t.moves(), 'slide'); // Not opened from one
    t.finish();
    t.back();
    assert.equal(t.moves(), 'zoom');
    t.finish();
    t.open('b');
    t.finish();
    t.open(undefined);
    t.finish();
    t.run('browseGoHome(view)');
    t.frame();
    t.frame();
    assert.equal(t.moves(), 'slide'); // More than one level
    t.finish();
    t.open(undefined, { prevPage: 'queue' }); // Did not slide, but the cover is not that of this one
    t.back();
    assert.equal(t.moves(), 'slide');
});

test('home that is only shown before something else opens is not where the cover is', () => {
    const t = load(2);
    t.tap('b');
    t.run('browseGoHome(view)');
    t.run('browseAddHistory(view); view.current = { id: "album" }');
    t.frame();
    t.frame();
    assert.equal(t.moves(), 'slide');
});

test('nothing if turned off, or with less motion', () => {
    const opens = change => {
        const t = load();
        change(t);
        t.open('b');
        t.back();
        assertClean(t);
        assert.equal(t.page.anims.length, 0);
    };
    opens(t => { t.state.pageAnimations = false; });
    opens(t => { t.context.reducedMotion = true; });
});

test('in the desktop layout it grows to the width of browse, and not of the window', () => {
    const t = load();
    t.state.desktopLayout = true;
    t.context.innerWidth = 1300; // There is room for the queue as well
    t.open('b');
    assert.equal(t.moves(), 'zoom');
    assert.match(t.page.anims.at(-2).frames[0].transform, / scale\(0\.375\)$/); // 150 of 400
    t.finish();
    t.contents(['b', 390, 200]); // Middle is below the queue
    t.back();
    assert.equal(t.moves(), 'slide');
});

test('a tap that is ignored does not change the cover', () => {
    const t = load();
    t.beforeOpen = () => t.tap('c'); // Whilst waiting for the first one
    t.open('b');
    assert.equal(t.covers()[0].src, 'b');
    t.finish();
    t.back();
    assert.equal(t.covers()[0].src, 'b');
});

test('a tap that opened nothing is not used for what is opened later', () => {
    // Now something is opened from a menu, which has the same image
    const opens = change => {
        const t = load(1);
        change(t);
        t.open(null, { current: { id: 'artist', image: 'b' } });
        return t.moves();
    };
    assert.equal(opens(t => t.tap('b')), 'zoom');
    assert.equal(opens(t => { t.tap('b'); t.run('browseGoBack(view)'); }), 'slide'); // Cancelled
    assert.equal(opens(t => { t.view.selection.add(1); t.tap('b'); }), 'slide');
    assert.equal(opens(t => { t.context.isAudioTrack = () => true; t.tap('b'); }), 'slide'); // Shows its menu
    const t = load(1);
    t.tap('b');
    t.run('browseGoHome(view)');
    assert.equal(vm.runInContext('pageZoomClick', t.context), undefined);
});

test('no animation is left behind if one can not be started', () => {
    const t = load();
    t.beforeOpen = () => {
        const clone = t.page.cloneNode;
        t.page.cloneNode = () => { const copy = clone(); return Object.assign(copy, { animate: fails(copy.animate, 0) }); }; // Below the page, which already has one
    };
    t.open('b');
    assertClean(t);
    for (const times of [1, 2]) { // The first, or second, one of the zoom
        const t2 = load();
        t2.beforeOpen = () => { t2.page.animate = fails(t2.page.animate, times); };
        t2.open('b');
        assertClean(t2);
    }
    const t3 = load();
    const show = t3.context.pageZoomShow;
    t3.context.pageZoomShow = (...args) => { show(...args); throw new Error('test'); };
    t3.open('b');
    assertClean(t3);
});

test('nothing happens if this is not loaded yet', () => {
    const t = load();
    t.context.pageZoomFrom = undefined;
    t.open('b');
    assertClean(t);
});

// Something that works a number of times
function fails(f, times) {
    return (...args) => {
        if (0 == times--) {
            throw new Error('test');
        }
        return f(...args);
    };
}

test('slide if the card is not loaded yet', () => {
    const t = load();
    t.context.npCardPath = undefined;
    t.open('b');
    assert.equal(t.moves(), 'slide');
    assert.equal(t.page.anims[0].state, 'running');
    t.finish();
    assertClean(t);
});

const scale = frame => Number(frame.transform.match(/scale\((.*)\)/)[1]);

function assertClean(t) {
    assert.deepEqual(t.parent.children, [t.page]);
    assert.equal(t.parent.classes.size, 0);
    assert.equal(Object.values(t.page.style).filter(v => '' != v && 'function' != typeof v).length, 0);
    assert.equal(t.page.images.filter(i => 'hidden' == i.style.visibility).length, 0);
    assert.equal(t.page.anims.filter(a => 'cancelled' != a.state).length, 0);
}

// Run the actual code, with just enough of a browser for it. The window is 400x800, its toolbars are 50 high, covers 150.
function load(depth = 0) {
    const frames = [], parent = { children: [], classes: new Set() };
    parent.classList = { add: c => parent.classes.add(c), remove: (...c) => c.forEach(i => parent.classes.delete(i)) };
    parent.appendChild = child => { child.parentNode = parent; parent.children = parent.children.filter(c => c != child).concat(child); };
    parent.addEventListener = parent.removeEventListener = () => {};

    const animated = elem => Object.assign(elem, { anims: [], style: { setProperty() {} }, remove: () => { parent.children = parent.children.filter(c => c != elem); },
        animate: (list, timing) => {
            const anim = { frames: list, timing, state: 'running', currentTime: 0 };
            anim.pause = () => { anim.state = 'paused'; };
            anim.play = () => { anim.state = 'running'; };
            anim.cancel = () => { anim.state = 'cancelled'; };
            elem.anims.push(anim);
            return anim;
        } });
    const makeImage = (src, left, top, more) => {
        const image = animated(Object.assign({ src, naturalWidth: 300, loading: 'lazy', rect: { left, top, width: 150, height: 150 } }, more));
        image.getBoundingClientRect = () => image.rect;
        // If it is lazy then a copy is not loaded at first
        image.cloneNode = () => makeImage(image.src, image.rect.left, image.rect.top, { naturalWidth: 'lazy' == image.loading ? 0 : image.copyWidth ?? image.naturalWidth });
        return image;
    };
    const makePage = images => {
        const page = animated({ images, offsetWidth: 400 });
        page.querySelectorAll = selector => selector.includes('img') ? page.images : [];
        page.querySelector = () => ({ getBoundingClientRect: () => ({ top: 50, bottom: 750 }) });
        page.cloneNode = () => makePage(page.images.map(i => i.cloneNode()));
        return page;
    };
    const page = makePage([makeImage('a', 0, 300), makeImage('b', 200, 300), makeImage('c', 0, 500)]);
    parent.appendChild(page);

    const state = { pageAnimations: true, desktopLayout: false, page: 'browse', detailedHomeItems: [], visibleMenus: new Set() };
    const view = { $store: { state, commit() {} }, pageElement: page, scrollElement: { getBoundingClientRect: () => ({ right: 400 }) }, select() {}, history: Array.from({ length: depth }, () => ({ grid: {}, items: [] })), items: [], top: [], historyDepth: depth,
                   current: null, grid: {}, menu: {}, selection: new Set(), $nextTick() {}, setLayoutAction() {}, refreshList() {}, nextReqId() {} };
    const context = vm.createContext({
        view, events: {}, reducedMotion: false, innerWidth: 400, innerHeight: 800, store: { state }, SEARCH_ID: 'search', GRID_MIN_HEIGHT: 0, GRID_STANDARD: 0, GRID_TOP: 0,
        VLIB_ACTION: 1, USE_LIST_ACTION: 2, USE_GRID_ACTION: 3, USE_ALT_GRID_ACTION: 4, NP_INFO: 'np-info', NP_EXPANDED: 'np-expanded', IS_MOBILE: true, IS_IOS: false,
        requestAnimationFrame: f => { frames.push(f); }, setTimeout: () => 1, clearTimeout() {}, addBrowserHistoryItem() {}, browseFetchHome() {},
        TOP_MYMUSIC_ID: 'my', MUSIC_ID_PREFIX: 'mm:', RANDOM_MIX_ID: 'mix', START_RANDOM_MIX_ID: 'start', STD_ITEM_GENRE: 'genre', STD_ITEM_YEAR: 'year', SECTION_FAVORITES: 'fav',
        isAudioTrack: () => false, isTextItem: () => false, LMS_DOUBLE_CLICK_TIMEOUT: 1, browseDoClick: (view, item) => { view.fetchingItem = item.id; },
        getComputedStyle: () => ({ borderTopLeftRadius: '6px', getPropertyValue: () => '' }) });
    context.document = { hidden: false, addEventListener: (name, f) => { context.events[name] = f; },
                         getElementById: id => 'main-toolbar' == id ? { getBoundingClientRect: () => ({ bottom: 50 }) } : null,
                         documentElement: { style: { getPropertyValue: () => '' } } };
    context.bus = { $on: (names, f) => [].concat(names).forEach(name => { context.events[name] = f; }) };
    context.window = context;
    context.matchMedia = () => ({ matches: context.reducedMotion });

    const read = file => fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const functions = read('browse-functions.js'), card = read('nowplaying-card.js');
    const code = ['browseAddHistory', 'browseClick', 'browseGoHome', 'browseGoBack', 'browseSnapshot', 'browseRestore', 'browseRestoreScroll']
        .map(name => functions.match(new RegExp('^function ' + name + '\\([\\s\\S]*?\\n\\}$', 'm'))[0]);
    const checkDepth = read('browse-page.js').match(/^        (checkDepth\(\) \{[\s\S]*?\n        \}),$/m)[1];
    vm.runInContext([card.match(/^const NP_CARD_(FRAME|PAGE_SPEED) .*$/mg).join('\n'), card.match(/^function npCardPath[\s\S]*?^}/m)[0],
                     read('page-slide.js'), read('page-zoom.js'), 'Object.assign(view, {' + checkDepth + '})', ...code].join('\n'), context);

    const t = { context, parent, page, view, state, run: code => vm.runInContext(code + '; view.checkDepth(); view.checkDepth()', context),
        frame: () => { frames.splice(0).forEach(f => f()); }, copy: () => parent.children[1], covers: () => parent.children.filter(c => 'page-zoom-cover' == c.className),
        contents: (...list) => { page.images = list.map(i => makeImage(...i)); },
        tap: what => {
            const image = 'number' == typeof what ? page.images[what] : page.images.find(i => i.src == what);
            context.browseClick(view, { id: 'album', image: image?.src, stdItem: 'album' }, 0, { currentTarget: { querySelector: () => image || null } });
        },
        open: (what, more = {}) => {
            if (null !== what) {
                t.tap(what);
            }
            if (t.beforeOpen) {
                t.beforeOpen();
            }
            t.run('browseAddHistory(view); Object.assign(view, ' + JSON.stringify(Object.assign({ fetchingItem: null, current: { id: 'album', image: 'number' == typeof what ? page.images[what].src : what }, prevPage: undefined }, more)) + ')');
            t.frame();
            t.frame();
        },
        back: () => { t.run('browseGoBack(view)'); t.frame(); t.frame(); },
        moves: () => parent.classes.has('page-zoom') ? 'zoom' : parent.classes.has('page-slide') ? 'slide' : 'none',
        current: () => vm.runInContext('pageSlide', context).anims[0],
        duration: () => t.current().timing.duration,
        finish: () => { t.current().onfinish(); t.frame(); } };
    return t;
}
