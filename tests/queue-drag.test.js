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
vm.runInContext([load('queue-page.js', 'queueDragPosition'), load('queue-page.js', 'queueDragPreview')].join('\n'), context);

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
