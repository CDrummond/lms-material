'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

// Execute the actual functions, not copies of them.
function load(file, name) {
    const source = fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const match = source.match(new RegExp('^function ' + name + '\\([\\s\\S]*?\\n\\}$', 'm'));
    assert.ok(match, name + ' not found in ' + file);
    return match[0];
}

const context = vm.createContext({ BROWSE_DRAG_DURATION: 200, BROWSE_FOLDER_EDGE: 0.25 });
vm.runInContext([load('utils.js', 'orderAfterDrop'), load('utils.js', 'originalId'), ...['browseParentMoves', 'browseDragOrigin', 'browseDragPosition', 'browseDragTarget', 'browseDragStyles']
    .map(name => load('browse-functions.js', name))].join('\n'), context);
const transforms = drag => Object.fromEntries(
    Object.entries(context.browseDragStyles(drag)).map(([index, style]) => [index, style.transform]));

function makeDrag(columns, from, more = {}) {
    return {
        shown: [10, 11, 13, 14, 15, 17, 18], // 12 and 16 are hidden
        from, dragged: [from], columns, width: 100, height: 50, left: 4, top: 8,
        folders: new Set(), sorted: false, ...more,
    };
}

function position(drag, x, y, scrolled = 0) {
    const view = { scrollElement: { scrollTop: scrolled, getBoundingClientRect: () => ({ left: 20, top: 30 }) } };
    const at = context.browseDragPosition(view, drag, x + 24, y + 38);
    return at && [at.pos, at.part];
}

function target(drag, pos, part) {
    const { to, into } = context.browseDragTarget(drag, { pos, part });
    return [to, into];
}

test('position in a scrolled row', () => {
    const drag = makeDrag(7, 1, { row: { scrollLeft: 100 } });
    assert.deepEqual(position(drag, 25, 10), [1, 0.25]);
    assert.deepEqual(position(drag, 250, 10), [3, 0.5]);
    assert.deepEqual(position(drag, 5000, 10), [6, 1]);
    assert.equal(position(drag, 250, -1), undefined);
    assert.equal(position(drag, 250, 51), undefined);
});

test('position in a grid, the last row of which is not full', () => {
    const drag = makeDrag(3, 4);
    assert.deepEqual(position(drag, 210, 10)[0], 2);
    assert.deepEqual(position(drag, 250, 10, 50), [5, 0.5]);
    assert.deepEqual(position(drag, 10, 110)[0], 6);
    assert.deepEqual(position(drag, 210, 110), [6, 1]);
    assert.deepEqual(position(drag, -15, 60), [3, 0]);
    assert.equal(position(drag, 10, 160), undefined);
});

test('position in a list', () => {
    const drag = makeDrag(1, 4);
    assert.deepEqual(position(drag, 500, 75), [1, 0.5]);
    assert.deepEqual(position(drag, 10, 25, 300), [6, 0.5]);
    assert.equal(position(drag, 10, 350), undefined);
});

test('a folder only moves away once the pointer is at its far end', () => {
    const drag = makeDrag(7, 3, { folders: new Set([1, 3, 5]) });
    assert.deepEqual(target(drag, 5, 0.1), [4, undefined]);
    assert.deepEqual(target(drag, 5, 0.5), [undefined, 5]);
    assert.deepEqual(target(drag, 5, 0.9), [5, undefined]);
    assert.deepEqual(target(drag, 1, 0.9), [2, undefined]);
    assert.deepEqual(target(drag, 1, 0.5), [undefined, 1]);
    assert.deepEqual(target(drag, 1, 0.1), [1, undefined]);
    assert.deepEqual(target(drag, 3, 0.5), [3, undefined]); // Not into itself
    assert.deepEqual(target(drag, 4, 0.5), [4, undefined]);
});

test('sorted favorites can only be moved into folders', () => {
    const drag = makeDrag(7, 3, { folders: new Set([0, 1]), sorted: true });
    assert.deepEqual(target(drag, 1, 0.1), [undefined, 1]);
    assert.deepEqual(target(drag, 4, 0.5), [undefined, undefined]);
    assert.deepEqual(target(drag, 3, 0.5), [undefined, undefined]);
});

test('items between the old and the new position move by one, also to another line', () => {
    const drag = makeDrag(3, 1);
    drag.to = 4;
    assert.deepEqual(transforms(drag), {
        10: 'none',
        11: 'translate(0px, 50px)',
        13: 'translate(-100px, 0px)',
        14: 'translate(200px, -50px)',
        15: 'translate(-100px, 0px)',
        17: 'none',
        18: 'none',
    });
});

test('several tracks move together, and leave their places', () => {
    const drag = makeDrag(1, 1, { dragged: [0, 1, 5], to: 3 });
    assert.deepEqual(transforms(drag), {
        10: 'translate(0px, 100px)',
        11: 'translate(0px, 100px)',
        13: 'translate(0px, -100px)',
        14: 'translate(0px, -100px)',
        15: 'translate(0px, 50px)',
        17: 'translate(0px, -50px)',
        18: 'none',
    });
});

test('tracks from the queue can be dropped anywhere in a playlist', () => {
    const drag = makeDrag(1, undefined, { dragged: [], ghosts: [{}, {}] });
    assert.equal(position(drag, 10, -5)[0], 0);
    assert.equal(position(drag, 10, 60)[0], 1);
    assert.equal(position(drag, 10, 1000)[0], 7);
    assert.ok(Object.values(transforms(drag)).every(t => t == 'none'));
    drag.to = 5;
    assert.deepEqual(Object.values(transforms(drag)), ['none', 'none', 'none', 'none', 'none', 'translate(0px, 100px)', 'translate(0px, 100px)']);
});

test('nothing is moved while the pointer is elsewhere', () => {
    assert.ok(Object.values(transforms(makeDrag(3, 1))).every(t => t == 'none'));
});

test('a favorite moved out of its folder ends up after that folder', () => {
    const top = [{ id: 'x' }, { id: 'folder', items: [{ id: 'a' }, { id: 'sub', items: [{ id: 'b' }, { id: 'c' }] }] }];
    const ids = items => items.map(i => i.items ? [i.id, ids(i.items)] : i.id);
    // What 'favorites move' makes LMS do
    const move = ([from, to]) => {
        const at = id => {
            const path = id.split('.').slice(1).map(Number), last = path.pop();
            return [path.reduce((items, i) => items[i].items, top), last];
        };
        const [source, index] = at(from), [target, pos] = at(to);
        assert.ok(pos < target.length);
        target.splice(pos, 0, source.splice(index, 1)[0]);
    };
    context.browseParentMoves('0123abcd.1.1.0').forEach(move);
    assert.deepEqual(ids(top), ['x', ['folder', ['a', ['sub', ['c']], 'b']]]);
    context.browseParentMoves('0123abcd.1.0').forEach(move);
    assert.deepEqual(ids(top), ['x', ['folder', [['sub', ['c']], 'b']], 'a']);
});

test('only favorites within a folder can be moved out of it', () => {
    assert.equal(context.browseParentMoves('0123abcd.1'), undefined);
    assert.equal(context.browseParentMoves('1'), undefined);
    assert.equal(context.browseParentMoves('1.2').length, 2);
});
