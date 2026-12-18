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

const context = vm.createContext({});
vm.runInContext([load('utils.js', 'orderAfterDrop'), load('queue-page.js', 'queueDragPosition'), load('queue-page.js', 'queueDragPreview'), load('queue-page.js', 'queueGhostPosition'), load('queue-page.js', 'queueGhostPreview'), load('queue-page.js', 'queueRemovePreview')].join('\n'), context);

// Order in which the items are shown
function shown(sizes, dragged, to) {
    const { offsets } = context.queueDragPreview(sizes, dragged, to);
    const tops = sizes.map((s, i) => sizes.slice(0, i).reduce((a, b) => a + b, 0) + (offsets[i] || 0));
    return sizes.map((s, i) => i).sort((a, b) => tops[a] - tops[b]);
}

// What 'moveQueueItems' in server.js makes LMS do
function moved(count, indexes, to) {
    const queue = Array.from({ length: count }, (v, i) => i);
    let before = 0, after = 0;
    for (const index of indexes) {
        const from = index < to ? index - before : index;
        const pos = index > to ? to + after + (before > 0 ? 1 : 0) : to;
        queue.splice(pos, 0, queue.splice(from, 1)[0]);
        index < to ? ++before : ++after;
    }
    return queue;
}

test('the position only depends on the size of the items', () => {
    const sizes = [70, 40, 40];
    assert.deepEqual([-5, 0, 69, 70, 110, 149, 500].map(y => context.queueDragPosition(sizes, y)), [0, 0, 0, 1, 2, 2, 2]);
});

test('items are shown in the order they will have', () => {
    const sizes = [70, 40, 40, 90, 40, 40, 40];
    for (const dragged of [[0], [3], [6], [1, 2], [0, 5], [2, 4, 6], [5, 1]]) {
        for (let to = 0; to < sizes.length; ++to) {
            if (!dragged.includes(to)) {
                assert.deepEqual(shown(sizes, dragged, to), moved(sizes.length, [...dragged].sort((a, b) => a - b), to), `${dragged} to ${to}`);
            }
        }
    }
});

test('nothing moves while the pointer is elsewhere, or at a dragged item', () => {
    assert.equal(context.queueDragPreview([40, 40, 40], [1], undefined).offsets.length, 0);
    assert.equal(context.queueDragPreview([40, 40, 40], [0, 2], 2).offsets.length, 0);
});

test('dragged in items go before the item whose upper half is under the pointer', () => {
    const sizes = [70, 40, 40];
    assert.deepEqual([-5, 34, 35, 89, 90, 129, 130, 500].map(y => context.queueGhostPosition(sizes, y)), [0, 0, 1, 1, 2, 2, 3, 3]);
});

test('items from there on make room for the dragged in ones', () => {
    const ghosts = [{}, {}];
    const preview = context.queueGhostPreview([70, 40, 40], ghosts, 48, 1);
    assert.equal(preview.ghostTop, 70);
    assert.deepEqual([0, 1, 2].map(i => preview.offsets[i] || 0), [0, 96, 96]);
    assert.equal(context.queueGhostPreview([70, 40, 40], ghosts, 48, 3).ghostTop, 150);
    assert.equal(context.queueGhostPreview([70, 40, 40], ghosts, 48, 3).offsets.length, 0);
    assert.equal(context.queueGhostPreview([70, 40, 40], ghosts, 48, undefined).ghosts, undefined);
});

test('items move up for the removed ones', () => {
    for (const dragged of [[0], [3], [6], [1, 2], [0, 5], [2, 4, 6]]) {
        const sizes = [70, 40, 40, 90, 40, 40, 40];
        const { offsets } = context.queueRemovePreview(sizes, dragged);
        const left = sizes.map((s, i) => i).filter(i => !dragged.includes(i));
        const tops = left.map(i => sizes.slice(0, i).reduce((a, b) => a + b, 0) + (offsets[i] || 0));
        const expected = left.map((i, n) => left.slice(0, n).reduce((a, j) => a + sizes[j], 0));
        assert.deepEqual(tops, expected, `${dragged}`);
    }
});
