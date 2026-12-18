// Run with: node --test tests/*.test.js
'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');
const HEIGHT = 700; // Top of the mini-player

test('dragging the mini-player up opens the card under the finger, and it stays open', () => {
    const t = load('browse');
    t.touch('touchstart', 720);
    t.touch('touchmove', 710); // Starts here
    assert.equal(t.state.page, 'now-playing');
    assert.equal(t.root.dataset.npCard, 'browse');
    assert.equal(t.root.dataset.npCardFull, true);
    assert.equal(t.view.$el.style.transform, 'translateY(700px)');
    t.touch('touchmove', 310);
    assert.equal(t.view.$el.style.transform, 'translateY(300px)');
    assert.equal(t.wrap.children.length, 3); // Dim, view, and copy with the mini-player
    t.touch('touchend', 310);
    assert.deepEqual(t.path(), [300, 0]);
    t.finish();
    assert.equal(t.state.page, 'now-playing');
    assertClean(t);
});

test('dragging the full view down closes it, to the page it was opened from', () => {
    for (const from of ['browse', 'queue']) {
        const t = load('now-playing', { prevPage: from });
        t.touch('touchstart', 200);
        t.touch('touchmove', 210);
        t.touch('touchmove', 610);
        const copy = t.wrap.children[2];
        assert.equal(copy.style.transform, 'translateY(400px)');
        assert.ok(copy.classes.has('np-full') && copy.inert);
        t.touch('touchend', 610);
        assert.deepEqual(t.path(), [400, HEIGHT]);
        t.finish();
        assert.equal(t.state.page, from);
        assertClean(t);
    }
});

test('it goes back after a short drag, but not after a flick', () => {
    const drag = (...points) => {
        const t = load('browse');
        points.forEach(([time, y], i) => {
            t.time = time;
            t.touch(0 == i ? 'touchstart' : i == points.length-1 ? 'touchend' : 'touchmove', y);
        });
        t.finish();
        assertClean(t);
        return t.state.page;
    };
    assert.equal(drag([0, 720], [100, 700], [1000, 600], [1500, 600]), 'browse');
    assert.equal(drag([0, 720], [100, 700], [1000, 500], [1500, 500]), 'now-playing');
    assert.equal(drag([0, 720], [100, 700], [130, 650], [145, 620]), 'now-playing');
    assert.equal(drag([0, 720], [16, 610], [32, 530], [52, 450]), 'now-playing');
    assert.equal(drag([0, 720], [200, 700], [700, 500]), 'now-playing'); // Only one move
    assert.equal(drag([0, 720], [16, 300], [500, 300], [530, 400], [545, 460]), 'browse');
});

test('the corners are square once the card is open', () => {
    for (const page of ['browse', 'now-playing']) {
        const t = dragging(page), square = 'inset(0px 0 0 0 round 0px 0px 0 0)';
        const card = [t.view.$el, t.wrap.children[2]].find(e => e.classes.has('np-card'));
        assert.equal(card.style.clipPath, 'inset(0px 0 0 0 round 12px 12px 0 0)');
        t.touch('touchend', 'browse' == page ? 310 : 520);
        const frames = card.anims[1].keyframes;
        assert.equal(frames[frames.length-1].clipPath, 'browse' == page ? square : card.style.clipPath);
        t.finish();
        assert.ok(!t.view.$el.style.clipPath);
    }
});

test('it moves by whole pixels of the screen', () => {
    const t = load('browse', { pixelRatio: 2.625 });
    t.commit('now-playing');
    const pixels = t.context.npCard.height*2.625;
    assert.ok(Math.abs(pixels-Math.round(pixels))<1e-6 && Math.abs(t.context.npCard.height-HEIGHT)<0.2);
    const t2 = swiping('browse', -60, { pixelRatio: 2.625 });
    assert.ok(Math.abs(t2.context.npCard.height-(Math.round(390*2.625)/2.625))<1e-6);
});

// Desktop layout, where now playing is not a page. As Vue does, with 'expand' for what largeView is set to
function desktop(options = {}) {
    const t = load('browse', options);
    t.state.desktopLayout = true;
    t.splitter = { style: {}, parentNode: t.wrap, getBoundingClientRect: () => ({ top: 48, height: 652 }) };
    t.splitter.querySelectorAll = () => [];
    t.splitter.cloneNode = () => t.below = Object.assign(t.context.document.createElement('div'), { positions: [] });
    t.wrap.children.unshift(t.splitter);
    t.context.document.querySelector = selector => '.lms-splitter' == selector ? t.splitter : null;
    t.context.pageSlideStop = () => {};
    t.expand = val => {
        t.context.npCardExpanded(t.view, val);
        t.view.$el.page = val ? 'now-playing' : 'browse';
        t.tick();
        t.frame();
        t.frame();
    };
    return t;
}

function assertDesktopClean(t) {
    assert.equal(t.context.npCard, undefined);
    assert.deepEqual(t.wrap.children, [t.splitter, t.view.$el]);
    assert.ok(!t.splitter.style.visibility);
}

test('desktop layout: expands from the bottom bar, and collapses into it', () => {
    const t = desktop();
    t.expand(true);
    assert.deepEqual([t.context.npCard.start, t.context.npCard.opening], [HEIGHT, true]);
    // Browse and queue have changed already, so a copy of what these were is seen
    assert.ok(t.wrap.children.includes(t.below));
    assert.equal(t.splitter.style.visibility, 'hidden');
    t.finish();
    assertDesktopClean(t);
    t.expand(false);
    assert.deepEqual([t.context.npCard.start, t.context.npCard.opening, t.context.npCard.below], [0, false, undefined]);
    t.finish();
    assertDesktopClean(t);
    assert.equal(t.state.page, 'browse');
});

test('desktop layout: turns round from where it is', () => {
    const t = desktop();
    t.expand(true);
    t.context.at = 300;
    t.expand(false);
    assert.deepEqual([t.context.npCard.start, t.context.npCard.opening], [300, false]);
    t.finish();
    assertDesktopClean(t);
});

test('desktop layout: turns round if it has not moved yet', () => {
    const t = desktop();
    t.expand(true);
    t.finish();
    t.context.npCardExpanded(t.view, false);
    t.view.$el.page = 'browse';
    t.tick();
    t.context.npCardExpanded(t.view, true); // Before the first frame
    t.view.$el.page = 'now-playing';
    t.tick();
    assert.deepEqual([t.context.npCard.start, t.context.npCard.opening], [0, true]);
    t.frame();
    t.frame();
    t.finish();
    assertDesktopClean(t);
});

test('desktop layout: clicks are not for the mini-player whilst it moves', () => {
    const css = fs.readFileSync(path.join(js, '..', 'css', 'desktop.css'), 'utf8');
    assert.match(css, /\n\.np-card-bar \{\s*pointer-events:none;/);
    assert.ok(!/\.np-card-bar [^{]*\{[^}]*pointer-events:auto/.test(css));
});

test('desktop layout: it is as if it had moved if anything fails', () => {
    for (const val of [true, false]) {
        for (const fault of [0, 1, 'pageSlideCopy', 'npCardShow', 'npCardShowBelow', 'pageSlideScroll']) {
            if (!val && 'npCardShowBelow' == fault) {
                continue;
            }
            const t = desktop();
            if (!val) {
                t.expand(true);
                t.finish();
            }
            'string' == typeof fault ? failAfter(t, fault) : (t.failAt = fault);
            t.expand(val);
            assert.ok('string' == typeof fault ? t.failed : -1 == t.failAt);
            assertDesktopClean(t);
            assert.deepEqual([Object.keys(t.root.dataset), t.view.$el.classes.size], [[], 0]);
        }
    }
});

test('desktop layout: Material goes on if turning round fails', () => {
    const t = desktop(), emitted = [];
    t.expand(true);
    t.context.bus.$emit = (...args) => emitted.push(args);
    t.context.DOMMatrix = class { constructor() { throw new Error('test'); } };
    t.largeViewChanged.call(t.view, false);
    assert.deepEqual(emitted, [['nowPlayingExpanded', false]]);
    assertDesktopClean(t);
});

test('desktop layout: what does not move it', () => {
    for (const change of [t => { t.state.pageAnimations = false; }, t => { t.state.desktopLayout = false; t.context.barHeight = '0px'; }, t => { t.view.info.show = true; },
                          t => { t.state.openDialogs.push('sleep'); }, t => { t.context.reducedMotion = true; }, t => { t.context.innerHeight = 200; }]) {
        const t = desktop();
        change(t);
        t.expand(true);
        assertDesktopClean(t);
    }
    const t = desktop();
    t.commit('now-playing'); // Not of this layout
    assert.equal(t.context.npCard, undefined);
});

test('all of the first move counts', () => {
    const t = load('browse');
    t.touch('touchstart', 720);
    t.touch('touchmove', 610);
    assert.equal(t.view.$el.style.transform, 'translateY(600px)');
});

test('it keeps the speed of the finger, and never goes past the end', () => {
    const { context } = load('browse');
    const path = (from, to, speed, rate='NP_CARD_SPEED') => Array.from(vm.runInContext(`npCardPath(${from}, ${to}, ${speed}, ${rate})`, context));
    for (const speed of [0, 1, 5, 50]) {
        const p = path(100, 700, speed);
        assert.equal(p[0], 100);
        assert.equal(p[p.length-1], 700);
        assert.ok(p.every((pos, i) => pos<=700 && (0==i || pos>=p[i-1])), 'speed ' + speed);
    }
    assert.ok(path(100, 700, 5)[1] > path(100, 700, 0)[1]);
    assert.ok(path(300, 0, 0).length < 40);
    assert.ok(path(300, 0, 0).length < path(300, 0, 0, 'NP_CARD_PAGE_SPEED').length);
});

test('an interrupted drag goes back at once', () => {
    for (const event of ['visibilitychange', 'layoutChanged', 'windowWidthChanged', 'windowHeightChanged', 'playerChanged', 'menuOpen', 'dlg.open']) {
        for (const page of ['browse', 'now-playing']) {
            const t = dragging(page);
            t.events[event]();
            t.events[event](); // Some come in pairs, before Vue has noticed the first
            t.tick();
            assert.equal(t.state.page, page, event);
            assertClean(t);
        }
    }
});

test('a second finger, or a cancelled touch, lets go of the card', () => {
    for (const end of [t => t.touch('touchstart', 300, 100, 2), t => t.touch('touchcancel', 310)]) {
        const t = dragging('browse');
        end(t);
        assert.deepEqual(t.path(), [300, HEIGHT]);
        t.finish();
        assert.equal(t.state.page, 'browse');
        assertClean(t);
    }
});

test('another page opened meanwhile is left alone', () => {
    const t = dragging('browse');
    t.commit('queue');
    assert.equal(t.state.page, 'queue');
    assertClean(t);

    const t2 = dragging('browse');
    t2.touch('touchend', 300);
    t2.commit('browse', () => t2.events.playerChanged()); // Before Vue has noticed the change
    assert.equal(t2.state.page, 'browse');
    assertClean(t2);
});

test('a moving card can be taken hold of', () => {
    const t = dragging('browse');
    t.touch('touchend', 300);
    t.context.at = 150;
    t.touched = t.other;
    t.touch('touchstart', 400);
    assert.equal(t.view.$el.style.transform, 'translateY(150px)');
    t.touch('touchmove', 800);
    assert.equal(t.view.$el.style.transform, 'translateY(550px)');
    t.touch('touchend', 800);
    t.finish();
    assert.equal(t.state.page, 'browse');
    assertClean(t);

    const t2 = load('browse');
    t2.commit('now-playing');
    t2.frame();
    t2.frame();
    t2.context.at = 150;
    t2.touched = t2.other;
    t2.touch('touchstart', 400);
    t2.events.playerChanged();
    t2.tick();
    assert.equal(t2.state.page, 'now-playing');
    assertClean(t2);
});

test('back whilst it settles goes back once, also if Android has cancelled a touch for that', () => {
    const swipe = (...ys) => t => { t.touch('touchstart', ys[0]); ys.slice(1).forEach(y => t.touch('touchmove', y)); t.time += 500; t.touch('touchend', ys.at(-1)); };
    const tap = page => t => { t.commit(page); t.frame(); t.frame(); };
    const [none, take, cancel] = [() => {}, t => t.touch('touchstart', 400), t => { t.touch('touchstart', 400); t.touch('touchmove', 440); t.touch('touchcancel', 440); }];
    const backs = [t => t.app.handleEsc(), t => t.popstate(), t => t.navigateBack()];
    for (const [from, prevPage, move, page, depth] of [
            ['browse', 'queue', tap('now-playing'), 'browse', 3], ['browse', 'queue', swipe(720, 710, 310), 'browse', 3], // Opens
            ['queue', 'browse', tap('now-playing'), 'queue', 3], ['queue', 'browse', swipe(720, 710, 310), 'queue', 3],
            ['now-playing', 'browse', tap('browse'), 'browse', 2], ['now-playing', 'browse', swipe(200, 210, 520), 'browse', 2], // Closes
            ['now-playing', 'queue', tap('queue'), 'now-playing', 3], ['now-playing', 'queue', swipe(200, 210, 520), 'now-playing', 3],
            ['browse', 'queue', swipe(720, 710, 700), 'browse', 2], ['queue', 'browse', swipe(720, 710, 700), 'browse', 3], // Let go of too soon
            ['now-playing', 'browse', swipe(200, 210, 220), 'browse', 3]]) {
        for (const touch of [none, take, cancel, t => { cancel(t); t.finish(); }]) {
            for (const back of backs) {
                const t = load(from, { prevPage });
                const browse = usePages(t, 3);
                move(t);
                assert.ok(t.context.npCard.anims.length>0);
                t.context.at = 150;
                t.touched = t.other;
                touch(t);
                t.state.lastSetPage = undefined; // Longer ago
                back(t);
                t.tick();
                t.frame();
                t.frame();
                if (undefined != t.context.npCard) {
                    t.finish();
                }
                assert.deepEqual([t.state.page, browse.history.length], [page, depth]);
                assertClean(t);
            }
        }
    }
});

test('it also moves without a drag, but not when navigation buttons are used', () => {
    const moves = (options, touch) => {
        const t = load('browse', options);
        t.commit('now-playing', () => { t.view.barOpened = touch; });
        t.frame();
        t.frame();
        const moved = t.view.$el.anims.length > 0;
        if (moved) {
            assert.deepEqual(t.path(), [HEIGHT, 0]);
            t.finish();
        }
        assertClean(t);
        if (2 == t.state.mobileBar) { // Not from the mini-player this time
            t.commit('browse');
            assertClean(t);
            t.commit('now-playing');
            assertClean(t);
        }
        return moved;
    };
    assert.equal(moves({}), true);
    assert.equal(moves({ mobileBar: 2 }), false);
    assert.equal(moves({ mobileBar: 2 }, true), true);
});

test('only move if enabled, in mobile layout, and nothing is in front', () => {
    const moves = change => {
        const t = load('browse');
        change(t);
        t.touch('touchstart', 720);
        const prevented = t.touch('touchmove', 700);
        assert.equal(prevented, 'now-playing' == t.state.page);
        if (!prevented) {
            t.commit('now-playing');
            assertClean(t);
        }
        return prevented;
    };
    assert.equal(moves(() => {}), true);
    assert.equal(moves(t => { t.state.pageAnimations = false; }), false);
    assert.equal(moves(t => { t.state.desktopLayout = true; }), false);
    assert.equal(moves(t => { t.state.openDialogs.push('sleep'); }), false);
    assert.equal(moves(t => { t.state.visibleMenus.add('browse'); }), false);
    assert.equal(moves(t => { t.context.barHeight = '0px'; }), false);
    assert.equal(moves(t => { t.context.reducedMotion = true; }), false);
    assert.equal(moves(t => { t.root.animate = undefined; }), false);
});

test('a copy of the page is needed', () => {
    const t = load('browse');
    t.context.pageSlideCopy = undefined; // Its file might not be loaded yet
    t.touch('touchstart', 720);
    assert.equal(t.touch('touchmove', 600), false);
    assert.equal(t.state.page, 'browse');
    t.commit('now-playing');
    assertClean(t);
});

test('the page changes as before if the card is not loaded', () => {
    const t = load('browse');
    t.context.window.npCardPageChanged = t.context.window.npCardStop = undefined;
    t.commit('now-playing');
    assertClean(t);
});

test('what does not drag the card', () => {
    const drags = (page, change, x, y) => {
        const t = load(page);
        change(t);
        t.touch('touchstart', 400, 100);
        t.touch('touchmove', 400+y, 100+x);
        return t.state.page != page;
    };
    assert.equal(drags('now-playing', () => {}, 0, 20), true);
    assert.equal(drags('now-playing', () => {}, 0, -20), false);
    assert.equal(drags('now-playing', () => {}, 25, 20), false);
    assert.equal(drags('now-playing', () => {}, 0, 5), false);
    assert.equal(drags('now-playing', t => { t.touched.inside.push('.np-slider'); }, 0, 20), false);
    assert.equal(drags('now-playing', t => { t.touched.inside.push('.v-btn'); }, 0, 20), false);
    assert.equal(drags('now-playing', t => { t.touched.scrollHeight = 500; }, 0, 20), false);
    assert.equal(drags('now-playing', t => { t.touched.inside = []; }, 0, 20), false); // e.g. toolbar
    assert.equal(drags('now-playing', t => { t.state.swipeVolume = true; t.touched.classList.add('np-cover'); }, 0, 20), false);
    assert.equal(drags('browse', () => {}, 0, 20), false);
    assert.equal(drags('browse', () => {}, 25, -20), false);
});

test('Material does not see the touches that move the card', () => {
    // Tap in another place than where the last touch began, which is a swipe if that one is still known
    const tap = t => {
        t.touched = t.other;
        t.touch('touchstart', 420, 300);
        t.touch('touchend', 420, 300);
    };
    const t = dragging('browse');
    t.touch('touchend', 310);
    t.finish();
    tap(t);
    assert.deepEqual(t.swipes, []);
    // Material ignores the start of a touch on these
    const row = dragging('browse');
    row.touch('touchend', 310);
    row.finish();
    row.commit('browse');
    row.state.detailedHomeItems = ['new'];
    row.touched = Object.assign(row.other, { classList: [] });
    row.context.intersect = () => ({ size: 1 });
    row.touch('touchstart', 725, 300);
    row.touch('touchend', 725, 300);
    assert.deepEqual(row.swipes, []);

    for (const seconds of [1, 2]) { // Taken hold of, also with another finger
        const t = dragging('browse');
        t.touch('touchend', 310);
        t.context.at = 150;
        t.touched = t.other;
        t.touch('touchstart', 400, 100);
        if (2 == seconds) {
            t.touch('touchstart', 400, 100, 2);
        } else {
            t.touch('touchend', 400, 100);
        }
        t.finish();
        tap(t);
        assert.deepEqual(t.swipes, []);
        assertClean(t);
    }

    const other = load('now-playing'); // Its own swipes still work
    other.touched = other.other;
    other.touch('touchstart', 400, 250);
    other.touch('touchend', 405, 100);
    assert.deepEqual(other.swipes, ['left']);
});

test('going back does not change the previous page', () => {
    for (const release of [t => { t.touch('touchend', 704); t.finish(); }, t => t.context.npCardStop()]) {
        const t = load('queue', { prevPage: 'browse' });
        t.touch('touchstart', 720);
        t.touch('touchmove', 704);
        assert.equal(t.state.page, 'now-playing');
        t.time += 500;
        release(t);
        t.tick();
        assert.deepEqual([t.state.page, t.state.prevPage, t.stored.prevPage], ['queue', 'browse', 'browse']);
        assertClean(t);
    }
    // Opened again without a touch, and then caught
    const t = load('now-playing', { prevPage: 'queue' });
    t.touch('touchstart', 200);
    t.touch('touchmove', 620);
    t.touch('touchend', 620);
    t.finish();
    assert.deepEqual([t.state.page, t.state.prevPage], ['queue', 'now-playing']);
    t.commit('now-playing');
    t.frame();
    t.frame();
    t.context.at = 300;
    t.touched = t.other;
    t.touch('touchstart', 400);
    t.touch('touchmove', 700);
    t.touch('touchend', 700);
    t.finish();
    assert.deepEqual([t.state.page, t.state.prevPage, t.stored.prevPage], ['queue', 'now-playing', 'now-playing']);
});

test('back ends a drag, and then works as usual', () => {
    const esc = t => { t.app.handleEsc(); t.tick(); return t.escaped.length; };
    for (const end of [() => {}, t => t.touch('touchcancel', 310)]) {
        const t = dragging('now-playing');
        end(t);
        assert.equal(esc(t), 1);
        assert.equal(t.state.page, 'now-playing');
        assertClean(t);

        const t2 = dragging('now-playing');
        end(t2);
        t2.app.handleEsc();
        t2.context.bus.$store.commit('setPage', 'queue'); // As now playing might do then, this is not to be ignored
        t2.tick();
        assert.equal(t2.state.page, 'queue');
        assertClean(t2);
    }

    const t2 = dragging('browse');
    t2.touch('touchend', 310);
    assert.equal(esc(t2), 1); // Already let go of, so now playing has been opened
    assert.equal(t2.state.page, 'now-playing');
    assertClean(t2);
});

test('it ends when the cover changes, and not with an empty queue', () => {
    const t = dragging('now-playing');
    t.coverChanged();
    assert.equal(t.state.page, 'now-playing');
    assertClean(t);

    const t2 = dragging('now-playing');
    t2.view.disableBtns = true;
    t2.coverChanged();
    assert.equal(t2.state.page, 'browse');
    assertClean(t2);

    // Was so before, and can be shown
    const t3 = load('now-playing', { mobileBar: 2 });
    t3.view.disableBtns = true;
    t3.touch('touchstart', 200);
    t3.touch('touchmove', 300);
    t3.touch('touchcancel', 300);
    t3.finish();
    assert.equal(t3.state.page, 'now-playing');
    assertClean(t3);
});

test('a tap leaves nothing behind', () => {
    const t = load('browse');
    t.touch('touchstart', 720);
    assert.equal(t.touch('touchend', 720), false);
    assert.deepEqual(t.touched.listeners, {});
});

test('text of the current track stays where it was scrolled to', () => {
    const t = load('now-playing');
    t.view.$el.scrollTop = 80;
    t.commit('browse');
    assert.equal(t.wrap.children[2].scrollTop, 80);
});

test('ids stay unique, and the toolbar colour does not fade in', () => {
    const t = dragging('browse');
    const copy = t.wrap.children[2];
    assert.equal(copy.ids[0].id, undefined); // Also in the full view
    assert.equal(copy.ids[1].id, 'np-bar');
    const seen = [];
    t.toolbar.style = { set transition(value) { seen.push([value, 'npCard' in t.root.dataset]); } };
    t.context.colorRead = () => { seen.push('drawn'); };
    t.touch('touchend', 300);
    t.finish();
    assert.deepEqual(seen, [['none', true], 'drawn', ['', false]]);
});

// Move sideways, by 'dist' from the middle of the window
function swiping(page, dist, options = {}, change = () => {}) {
    const t = load(page, Object.assign({ touched: '.v-list' }, options));
    change(t);
    t.touch('touchstart', 400, 195);
    t.touch('touchmove', 400, 195 + (dist < 0 ? -10 : 10));
    t.touch('touchmove', 402, 195 + dist);
    return t;
}

test('swiping moves the pages with the finger, next to each other', () => {
    const at = elem => elem.style.transform, x = pos => 'translateX(' + pos + 'px)';
    const [NAV, NO_NAV] = [{ mobileBar: 2 }, { mobileBar: 3 }];
    for (const [options, page, left, right] of [[NAV, 'browse', 'now-playing', 'queue'], [NAV, 'now-playing', 'queue', 'browse'], [NAV, 'queue', 'browse', 'now-playing'],
                                                [NO_NAV, 'browse', 'queue', 'queue'], [NO_NAV, 'now-playing', 'queue', 'browse'], [NO_NAV, 'queue', 'browse', 'browse']]) {
        for (const [dir, to] of [[-1, left], [1, right]]) {
            const t = swiping(page, dir * 160, options);
            assert.equal(t.state.page, to);
            const [bar, full] = 'now-playing' == to ? [t.wrap.children[1], t.view.$el] : [t.view.$el, t.wrap.children[1]];
            const elem = page => 'now-playing' == page ? full : t.views[page + '-view'];
            assert.equal(t.wrap.children.length, [page, to].includes('now-playing') ? 2 : 1); // No copy unless needed
            assert.equal(at(elem(page)), x(dir * 150));
            assert.equal(at(elem(to)), x(dir * (150 - 390)));
            // Mini-player belongs to the list, unless both pages have it
            assert.equal(at(bar), 'now-playing' == page ? x(dir * (150 - 390)) : 'now-playing' == to ? x(dir * 150) : undefined);
            t.touch('touchend', 402, 195 + (dir * 160));
            t.finish();
            assert.equal(t.state.page, to);
            assertClean(t);
        }
    }
});

test('navigation buttons move the pages sideways, in the order of these buttons', () => {
    const pages = ['browse', 'now-playing', 'queue'];
    for (const mobileBar of [1, 2]) {
        for (const from of pages) {
            for (const to of pages.filter(page => page != from)) {
                const t = load(from, { mobileBar });
                t.tab(to);
                assert.equal(t.context.npCard.dir, pages.indexOf(to) > pages.indexOf(from) ? -1 : 1);
                assert.equal(t.wrap.children.length, [from, to].includes('now-playing') ? 2 : 1); // Now playing is not shown between the others
                t.frame();
                t.frame();
                t.finish();
                assert.equal(t.state.page, to);
                assertClean(t);
            }
        }
    }
});

test('another button can be used before the pages have settled', () => {
    const t = load('browse', { mobileBar: 2, touched: '#nav-bar' });
    t.tab('now-playing');
    t.frame();
    t.frame();
    t.touch('touchstart', 800, 330);
    assert.notEqual(t.context.app.touch, undefined); // Others see it as well, as the button has a long press
    t.touch('touchend', 800, 330);
    t.tick();
    assertClean(t);
    t.tab('queue');
    assert.deepEqual([t.context.npCard.page, t.context.npCard.dir], ['queue', -1]);
    t.frame();
    t.frame();
    t.finish();
    assert.equal(t.state.page, 'queue');
    assertClean(t);
});

test('only buttons do that', () => {
    const t = load('browse', { mobileBar: 2 });
    t.commit('queue');
    assert.equal(t.context.npCard, undefined);
    t.state.openDialogs.push('info');
    t.tab('browse');
    assert.equal(t.context.npCard, undefined);
    t.state.openDialogs.pop();
    t.commit('now-playing'); // Was not from a button
    assert.equal(t.context.npCard, undefined);
    t.state.pageAnimations = false;
    t.tab('queue');
    assert.equal(t.state.page, 'queue');
    assert.deepEqual([t.context.npCard, t.context.npCardTab], [undefined, false]);
});

test('tapping Browse again and then Playing is not a swipe to Queue', () => {
    const t = load('browse', { mobileBar: 2, touched: '#nav-bar' });
    t.state.pageAnimations = false;
    t.nav.items = [{ page: 'browse' }];
    t.touched.id = 'navbtn-0';
    t.touched.listeners.touchend = event => t.nav.icnPressed(false, t.touched, event);
    t.touch('touchstart', 800, 65);
    assert.equal(t.touch('touchend', 800, 65), true); // No click on the button underneath
    t.touched = t.other;
    t.touch('touchstart', 800, 195);
    t.touch('touchend', 800, 195);
    assert.deepEqual(t.swipes, []);
});

test('an interrupted touch is not part of the next swipe', () => {
    const t = load('browse', { mobileBar: 2, touched: '#nav-bar' });
    t.touch('touchstart', 800, 65); // No touchend
    t.touch('touchstart', 800, 195);
    t.touch('touchend', 800, 195);
    assert.deepEqual([t.swipes, t.context.app.touch], [[], undefined]);
});

test('swiping can start on a navigation button, and is not a tap on it', () => {
    const swipe = inside => {
        const t = load('browse', { mobileBar: 2, touched: '.v-btn' });
        t.touched.inside.push(...inside);
        t.touched.longpress = { moved: false };
        t.touch('touchstart', 800, 195);
        t.touch('touchmove', 800, 180);
        return t;
    };
    assert.equal(swipe([]).context.npCard, undefined);
    const t = swipe(['#nav-bar']);
    assert.deepEqual([t.state.page, t.context.npCard.dir, t.touched.longpress.moved], ['now-playing', -1, true]);
    t.touch('touchend', 800, 30);
    t.finish();
    assert.equal(t.state.page, 'now-playing');
    assertClean(t);
});

test('a short or interrupted swipe goes back', () => {
    for (const page of ['browse', 'now-playing', 'queue']) {
        for (const end of [t => { t.time += 500; t.touch('touchend', 402, 135); t.finish(); }, t => { t.touch('touchcancel', 402, 135); t.finish(); },
                           t => { t.events.playerChanged(); t.tick(); }, t => { t.app.handleEsc(); t.tick(); }]) {
            const t = swiping(page, -60, { prevPage: 'other' });
            assert.notEqual(t.state.page, page);
            end(t);
            assert.deepEqual([t.state.page, t.state.prevPage, t.stored.prevPage], [page, 'other', 'other']);
            assertClean(t);
        }
    }
});

test('pages can be swiped again before they have settled', () => {
    const t = swiping('browse', -160, { mobileBar: 2 });
    t.touch('touchend', 402, 35);
    t.touch('touchstart', 400, 195);
    assert.equal(t.state.page, 'now-playing');
    assertClean(t);
    t.touch('touchmove', 400, 175);
    assert.equal(t.state.page, 'queue');

    // Also if it was going back, and never by what Material does itself
    const t2 = swiping('now-playing', -60, { prevPage: 'queue' });
    t2.time += 500;
    t2.touch('touchend', 402, 135);
    const page = t2.touched;
    t2.touched = t2.other; // This catches touches, until the pages are at rest
    t2.context.elementAt = () => 'npCard' in t2.root.dataset ? t2.other : page;
    t2.touch('touchstart', 400, 100);
    assert.equal(t2.state.page, 'now-playing');
    assertClean(t2);
    t2.touch('touchmove', 400, 110);
    t2.touch('touchmove', 400, 300);
    assert.equal(t2.state.page, 'browse');
    t2.touch('touchend', 400, 300);
    t2.finish();
    assert.deepEqual([t2.state.page, t2.swipes], ['browse', []]);
    assertClean(t2);

    // Same for one that is not for us, e.g. on the cover
    const t3 = swiping('now-playing', -60);
    t3.time += 500;
    t3.touch('touchend', 402, 135);
    page.classList.add('np-cover');
    t3.state.swipeChangeTrack = true;
    t3.touched = t3.other;
    t3.context.elementAt = () => page;
    t3.touch('touchstart', 400, 100);
    t3.touch('touchmove', 400, 300);
    t3.touch('touchend', 400, 300);
    assert.deepEqual([t3.state.page, t3.swipes], ['now-playing', []]);
});

test('Material swipes to the same pages, if it is not done here', () => {
    const page = (from, direction, options, change = () => {}) => {
        const t = load(from, options);
        change(t);
        return t.app.swipePage(direction);
    };
    for (const [from, left, right] of [['browse', 'now-playing', 'queue'], ['now-playing', 'queue', 'browse'], ['queue', 'browse', 'now-playing']]) {
        assert.deepEqual([page(from, 'left', { mobileBar: 2 }), page(from, 'right', { mobileBar: 2 })], [left, right]);
    }
    const off = t => { t.state.pageAnimations = false; };
    for (const [from, left, right] of [['browse', 'queue', 'queue'], ['now-playing', 'queue', 'queue'], ['queue', 'browse', 'browse']]) { // As before
        assert.deepEqual([page(from, 'left', {}, off), page(from, 'right', {}, off)], [left, right]);
    }
    assert.deepEqual([page('now-playing', 'left'), page('now-playing', 'right')], ['queue', 'browse']);
});

test('a cancelled swipe goes back to now playing, also if that was empty', () => {
    for (const dist of [-60, 60]) {
        const t = swiping('now-playing', dist, { mobileBar: 2 }, t => { t.view.disableBtns = true; });
        t.touch('touchcancel', 402, 195 + dist);
        t.finish();
        assert.equal(t.state.page, 'now-playing');
        assertClean(t);
    }
});

test('a new cover, or emptied queue, whilst swiping between browse and queue', () => {
    const t = swiping('browse', -160);
    t.coverChanged();
    assert.equal(t.state.page, 'queue');
    t.touch('touchend', 402, 35);
    t.finish();
    assert.equal(t.state.page, 'queue');
    assertClean(t);

    const t2 = swiping('queue', -60);
    t2.view.disableBtns = true;
    t2.coverChanged();
    t2.touch('touchcancel', 402, 135);
    t2.finish();
    assert.equal(t2.state.page, 'browse');
    assertClean(t2);
});

test('all else is cleaned up if an animation can not be cancelled', () => {
    const t = load('browse');
    t.commit('now-playing');
    t.frame();
    t.frame();
    t.context.npCard.anims[0].cancel = () => { throw new Error('test'); };
    t.finish();
    assert.equal(t.context.npCard, undefined);
    assert.deepEqual([t.wrap.children, Object.keys(t.root.dataset), t.view.$el.classes.size], [[t.view.$el], [], 0]);
    assert.ok(!t.view.$el.style.transform);
});

// Makes this function of the actual code fail, after it has done its work
function failAfter(t, name) {
    const real = t.context[name];
    t.context[name] = (...args) => {
        real(...args);
        t.failed = true;
        throw new Error('test');
    };
}

test('nothing is left behind if an animation can not be started', () => {
    const t = swiping('queue', 0); // Goes back
    t.failAt = t.context.npCard.parts.length-1;
    t.touch('touchend', 402, 295);
    assert.equal(t.failAt, -1);
    assert.equal(t.state.page, 'queue');
    assertClean(t);
    for (const [from, to, mobileBar] of [['browse', 'queue', 2], ['browse', 'now-playing', 2], ['now-playing', 'queue', 2], ['browse', 'now-playing', 3], ['now-playing', 'browse', 3]]) {
        for (const failAt of [0, 1]) {
            const t = load(from, { mobileBar });
            t.failAt = failAt;
            2 == mobileBar ? t.tab(to) : t.commit(to);
            t.frame();
            t.frame();
            t.tick();
            assert.equal(t.failAt, -1);
            assert.equal(t.state.page, to);
            assertClean(t);
        }
    }
});

test('the page still changes if the card can not be shown', () => {
    for (const [name, change] of [['npCardShowPages', t => t.tab('queue')], ['npCardShowPages', t => t.tab('now-playing')], ['npCardShow', t => t.commit('now-playing')],
                                  ['pageSlideCopy', t => t.commit('now-playing')], ['pageSlideScroll', t => t.commit('now-playing')], ['npCardMove', t => t.commit('now-playing')],
                                  ['npCardSettle', t => { t.commit('now-playing'); t.frame(); t.frame(); }]]) {
        const t = load('browse', { mobileBar: name.endsWith('Pages') ? 2 : 3 });
        failAfter(t, name);
        change(t);
        assert.ok(t.failed && 'browse' != t.state.page, name);
        assertClean(t);
    }
    const t = load('browse'); // Also whilst it is dragged
    failAfter(t, 'npCardShow');
    t.touch('touchstart', 720);
    t.touch('touchmove', 700);
    t.touch('touchmove', 600);
    t.touch('touchend', 600);
    assert.equal(t.state.page, 'now-playing');
    assert.equal(t.context.npCardTouch, undefined);
    assertClean(t);
});

test('what does not swipe the pages', () => {
    const swipes = (page, change, options) => swiping(page, -100, options, change).state.page != page;
    const start = x => t => { const touch = t.touch; t.touch = (type, y, pos) => touch(type, y, pos - 195 + x); };
    assert.equal(swipes('browse', () => {}), true);
    assert.equal(swipes('browse', start(47)), false);
    assert.equal(swipes('browse', start(343)), false);
    assert.equal(swipes('browse', t => { t.touched.scrollWidth = 500; }), false); // e.g. row on the home screen
    assert.equal(swipes('browse', t => { t.touched.inside.push('.v-slider'); }), false);
    assert.equal(swipes('browse', t => { t.state.visibleMenus.add('browse'); }), false);
    assert.equal(swipes('browse', t => { t.state.openDialogs.push('sleep'); }), false);
    assert.equal(swipes('browse', t => { t.state.pageAnimations = false; }), false);
    assert.equal(swipes('browse', t => { t.context.barHeight = '0px'; }), true); // Does not need the mini-player
    assert.equal(swipes('browse', t => { t.app.queueEmpty = true; }), false);
    assert.equal(swipes('browse', t => { t.app.queueEmpty = true; }, { mobileBar: 2 }), true);
    const slider = y => t => { t.view.$el.ids[0].getBoundingClientRect = () => ({ x: 40, y, width: 310, height: 10 }); };
    assert.equal(swipes('now-playing', slider(405)), false); // Close to the position slider
    assert.equal(swipes('now-playing', slider(433)), true);
    // Items of a list are dragged once held
    const hold = ms => t => { const touch = t.touch; t.touched.inside.push('[draggable=true]'); t.touch = (type, ...pos) => { touch(type, ...pos); t.time += ms - 100; }; };
    assert.equal(swipes('queue', hold(249)), true);
    assert.equal(swipes('queue', hold(250)), false);
    // Material uses these to change track, or the volume
    const cover = setting => t => { t.touched.classList.add('np-cover'); t.state[setting] = true; };
    assert.equal(swipes('now-playing', cover('swipeChangeTrack')), false);
    assert.equal(swipes('now-playing', cover('swipeVolume')), true);
});

// What the pages themselves do to go back. Returns browse, which has this many levels
function usePages(t, depth) {
    const read = file => fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const run = (file, regex) => vm.runInContext('(' + read(file).match(regex)[1] + ')', t.context);
    const browse = { $store: t.view.$store, selection: new Set(), history: Array(depth).fill({}), goBack: () => browse.history.pop() };
    const views = [['browse', browse], ['queue', { $store: t.view.$store, selection: new Set() }], ['nowplaying', t.view]];
    const escs = views.map(([name, view]) => run(name + '-page.js', /'escPressed', (function\(\) \{[\s\S]*?\n        \})\.bind/).bind(view));
    t.context.bus.$emit = name => { 'esc' == name ? t.app.handleEsc() : 'escPressed' == name && escs.forEach(f => f()); };
    t.context.historyStatePos = run('utils.js', /^(function historyStatePos[\s\S]*?^\})/m);
    const popstate = run('main.js', /'popstate', (function[\s\S]*?\n            \})/);
    t.popstate = () => popstate({ state: { pos: 0 }, preventDefault() {} });
    t.navigateBack = run('utils-deferred.js', /^(function navigateBack[\s\S]*?^\})/m);
    return browse;
}

function dragging(page) {
    const t = load(page);
    const [start, end] = 'browse' == page ? [720, 310] : [200, 520];
    t.touch('touchstart', start);
    t.touch('touchmove', start + ('browse' == page ? -10 : 10));
    t.touch('touchmove', end);
    assert.equal(t.wrap.children.length, 3);
    return t;
}

function assertClean(t) {
    assert.deepEqual(t.wrap.children, [t.view.$el]);
    assert.deepEqual(Object.keys(t.root.dataset), []);
    assert.equal(t.view.$el.classes.size, 0);
    assert.ok(Object.values(t.views).every(e => !e.style.transform && 0 == e.anims.length));
    assert.ok(!t.view.$el.style.transform && !t.view.$el.style.opacity);
    assert.equal(vm.runInContext('npCard', t.context), undefined);
}

// Run the actual code, with just enough of a browser for it
function load(page, options = {}) {
    const frames = [], ticks = [], wrap = { children: [], scrollHeight: 0, clientHeight: 0 };
    const t = { events: {}, time: 0, wrap };
    const state = t.state = { pageAnimations: true, desktopLayout: false, page, prevPage: options.prevPage || 'browse', mobileBar: options.mobileBar || 3,
                              nowPlayingFull: true, nowPlayingBackdrop: true, openDialogs: [], visibleMenus: new Set(), detailedHomeItems: [], swipeVolume: false };

    const makeElem = more => {
        const elem = Object.assign({ style: {}, classes: new Set(), anims: [], listeners: {}, inside: [], querySelectorAll: () => [], scrollHeight: 0, clientHeight: 0, scrollWidth: 0, clientWidth: 0, scrollTop: 0, scrollLeft: 0, parentElement: null }, more);
        elem.classList = { add: (...names) => names.forEach(n => elem.classes.add(n)), remove: (...names) => names.forEach(n => elem.classes.delete(n)),
                           contains: name => elem.classes.has(name) };
        elem.closest = selectors => selectors.split(', ').some(s => elem.inside.includes(s)) ? elem : null;
        elem.addEventListener = (name, f) => { elem.listeners[name] = f; };
        elem.removeEventListener = name => { delete elem.listeners[name]; };
        elem.dispatchEvent = event => { assert.equal(elem.listeners[event.type], undefined); material.listeners[event.type].call(material, event); };
        elem.remove = () => { wrap.children = wrap.children.filter(c => c != elem); };
        elem.getBoundingClientRect = () => elem.rect || { left: 0, top: 0, width: 0, height: 0, bottom: 0 };
        elem.animate = (keyframes, timing) => {
            if (0 == t.failAt--) {
                throw new Error('test');
            }
            const anim = { keyframes, timing, cancel() { elem.anims = elem.anims.filter(a => a != anim); } };
            elem.anims.push(anim);
            return anim;
        };
        return elem;
    };
    // The now playing view, which either has the mini-player or everything
    const makeView = page => {
        const view = makeElem({ parentNode: wrap, page, ids: [{ id: 'pos-slider', getBoundingClientRect: () => ({ x: 40, y: 600, width: 310, height: 10 }) }, { id: 'np-bar' }] });
        view.ids.forEach(e => { e.removeAttribute = () => { e.id = undefined; }; });
        const bar = makeElem({ rect: { top: HEIGHT } }), small = makeElem({ rect: { left: 0, top: HEIGHT+2, width: 50, height: 50 } });
        const cover = makeElem({ rect: { left: 20, top: 70, width: 300, height: 300 } }), image = makeElem({ rect: { left: 0, top: 60 }, querySelector: () => cover });
        view.querySelector = selector => {
            const isFull = 'now-playing' == view.page;
            return selector.startsWith('.np-image') ? (isFull ? image : null) : '.np-page' == selector ? (isFull ? view : null) :
                   isFull ? null : '.np-bar' == selector ? bar : small;
        };
        view.querySelectorAll = selector => '[id]' == selector ? view.ids : selector.includes('np-track-info') ? [view] : [];
        view.cloneNode = () => makeView(view.page);
        return view;
    };
    wrap.insertBefore = (elem, before) => { wrap.children.splice(wrap.children.indexOf(before), 0, elem); };
    wrap.appendChild = elem => { wrap.children.push(elem); };

    t.views = { 'browse-view': makeElem(), 'queue-view': makeElem() };
    const material = makeElem(); // Has the listeners of Material itself
    t.other = makeElem({ className: '' });
    const root = t.root = makeElem({ dataset: {}, style: { setProperty() {}, getPropertyValue: () => context.barHeight } });
    t.toolbar = makeElem();
    t.touched = makeElem({ className: '', inside: [options.touched || ('now-playing' == page ? '.np-page' : '.np-bar')] });
    const context = t.context = vm.createContext({ barHeight: '60px', devicePixelRatio: options.pixelRatio || 1, reducedMotion: false, MBAR_REP_NAV: 3, colorRead() {},
        setTimeout() {}, clearTimeout() {}, MBAR_NONE: 0, IGNORE_SWIPE_START_ON: new Set(), intersect: () => new Set(), innerWidth: 390, innerHeight: 844,
        requestAnimationFrame: f => { frames.push(f); }, Event: class { constructor(type) { this.type = type; } },
        DOMMatrix: class { constructor() { this.m42 = context.at; } }, LMS_MIN_NP_LARGE_INFO_HEIGHT: 250,
        getComputedStyle: elem => ({ visibility: 'visible', overflowX: 'auto', overflowY: 'auto', getPropertyValue: () => '', transform: elem.style?.transform, get backgroundColor() { return context.colorRead(elem); } }) });
    context.window = context;
    context.matchMedia = () => ({ matches: context.reducedMotion });
    context.document = { hidden: false, documentElement: root, addEventListener: (name, f) => { t.events[name] = f; }, createElement: () => makeElem(), elementFromPoint: () => context.elementAt ? context.elementAt() : t.touched,
                         getElementById: id => t.views[id] || ('main-toolbar' == id ? t.toolbar : 'pos-slider' == id ? t.view.$el.ids[0] : wrap.children[wrap.children.length-1].ids[1]) };

    const view = t.view = { $el: makeView(page), info: { show: false }, disableBtns: false, $nextTick: f => { ticks.push(f); } };
    wrap.children.push(view.$el);
    // As setPage() of the store. Vue then calls the watcher, updates the page, and runs what waits for that
    const hook = {};
    view.$store = context.store = { state, commit: (name, value) => {
        const before = state.page;
        hook.store.setPage(state, value);
        if (before == state.page) {
            return;
        }
        ticks.push(() => {
            hook.pageChanged.call(view, state.page, before);
            view.$el.page = state.page;
        });
    } };
    t.escaped = [];
    context.bus = { $store: view.$store, $on: (names, f) => names.forEach(name => { t.events[name] = f; }), $emit: name => { if ('escPressed' == name) { t.escaped.push(name); } } };
    context.emitTextColor = () => {};
    t.stored = {};
    context.setLocalStorageVal = (name, value) => { t.stored[name] = value; };

    const read = file => fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const extract = (file, regex) => vm.runInContext('(' + read(file).match(regex)[1] + ')', context);
    const methods = (file, regex) => vm.runInContext('({' + read(file).match(regex)[0] + '})', context);
    vm.runInContext(read('utils.js').match(/^function getTouchPos[\s\S]*?^}/m)[0], context);
    vm.runInContext(read('page-slide.js').match(/^const PAGE_SLIDE_SCROLLABLE.*$/m)[0] + 'const PAGE_SLIDE_PROPERTIES = [];' +
                    read('page-slide.js').match(/^function pageSlide(Copy|Scroll|Try)[\s\S]*?^}/mg).join('\n'), context);
    vm.runInContext(read('nowplaying-card.js'), context);
    hook.pageChanged = extract('nowplaying-page.js', /^        '\$store\.state\.page': (function[\s\S]*?\n        \})/m);
    hook.store = methods('store.js', /^        setPage\(state, val\)[\s\S]*?^        }/m);
    t.largeViewChanged = extract('nowplaying-page.js', /^        'largeView': (function[\s\S]*?\n        \})/m);
    const coverChanged = extract('nowplaying-page.js', /^        'coverUrl': (function[\s\S]*?\n        \})/m);
    t.coverChanged = () => { coverChanged.call(view); t.tick(); };
    // Touches as handled by Material
    t.swipes = [];
    t.app = context.app = Object.assign({ $store: view.$store, queueEmpty: false, swipe: direction => t.swipes.push(direction) },
        methods('main.js', /^        touchStart\(ev\)[\s\S]*?(?=^        swipe\()/m), methods('main.js', /^        handleEsc\(\)[\s\S]*?^        }/m));
    context.Vue = { use: plugin => plugin.install(context.Vue), directive: (name, d) => { context.Vue[name] = d; } };
    vm.runInContext(read('../lib/vue-touch-events.js'), context);
    ['Start', 'End'].forEach(name => context.Vue.touch.bind(material, { arg: name.toLowerCase(), modifiers: {}, value: ev => t.app['touch' + name](ev) }));

    t.nav = methods('bottomnav.js', /^        icnPressed\([\s\S]*?^        tabPressed\([\s\S]*?^        }/m);
    t.nav.$store = view.$store;
    t.tab = page => {
        state.lastSetPage = undefined;
        t.nav.tabPressed(page, false);
        t.tick();
    };

    t.tick = () => { while (ticks.length) { ticks.shift()(); } };
    t.frame = () => frames.splice(0).forEach(f => f());
    t.commit = (page, before = () => {}) => {
        state.lastSetPage = undefined;
        view.$store.commit('setPage', page);
        before();
        t.tick();
    };
    t.touch = (type, y, x = 100, fingers = 1) => {
        let prevented = false, stopped = false;
        const point = { clientX: x, clientY: y };
        const event = { type, target: t.touched, touches: 'touchend' == type || 'touchcancel' == type ? [] : Array(fingers).fill(point), changedTouches: [point],
                        cancelable: true, timeStamp: t.time, preventDefault() { prevented = true; }, stopPropagation() { stopped = true; } };
        for (const listener of ['touchstart' == type && t.events.touchstart, t.touched.listeners[type], material.listeners[type]]) {
            if (listener && !stopped) {
                listener.call(material, event);
            }
        }
        t.time += 100;
        t.tick();
        return prevented;
    };
    const top = () => [view.$el, ...wrap.children].find(e => e.anims.length && e.classes.has('np-card'));
    t.path = () => {
        const keyframes = top().anims[0].keyframes, y = k => parseFloat(k.transform.match(/translateY\((.*)px\)/)[1]);
        return [y(keyframes[0]), y(keyframes[keyframes.length-1])];
    };
    t.finish = () => { context.npCard.anims[0].onfinish(); t.tick(); };
    return t;
}
