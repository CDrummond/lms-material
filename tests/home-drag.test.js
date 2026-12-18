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

// The dragged item is moved by 'transform', which getBoundingClientRect() includes
function makeDrag(columns, from, scrolled = 0) {
    const moved = { m41: 70, m42: 30 };
    return {
        shown: [10, 11, 13, 14, 15, 17, 18], // 12 and 16 are hidden
        from, columns, width: 100, height: 50,
        elem: {
            getBoundingClientRect: () => ({
                left: ((from % columns) * 100) - scrolled + moved.m41,
                top: (Math.floor(from / columns) * 50) + moved.m42,
            }),
        },
    };
}

const context = vm.createContext({
    HOME_DRAG_DURATION: 200,
    getComputedStyle: () => ({ transform: '' }),
    DOMMatrix: function() { return { m41: 70, m42: 30 }; },
});
vm.runInContext([load('utils.js', 'arrayMove'), load('browse-functions.js', 'browseHomeDragPosition'),
    load('browse-functions.js', 'browseHomeDragStyles')].join('\n'), context);
const position = context.browseHomeDragPosition;
const transforms = drag => Object.fromEntries(
    Object.entries(context.browseHomeDragStyles(drag)).map(([index, style]) => [index, style.transform]));

test('position in a scrolled row does not depend on where the dragged item is shown', () => {
    const drag = makeDrag(7, 1, 100);
    assert.equal(position(drag, 5, 10), 1);
    assert.equal(position(drag, 250, 10), 3);
    assert.equal(position(drag, 5000, 10), 6);
    assert.equal(position(drag, 250, -1), undefined);
    assert.equal(position(drag, 250, 51), undefined);
});

test('position in a grid, the last row of which is not full', () => {
    const drag = makeDrag(3, 4);
    assert.equal(position(drag, 210, 10), 2);
    assert.equal(position(drag, 10, 110), 6);
    assert.equal(position(drag, 210, 110), 6);
    assert.equal(position(drag, 10, 160), undefined);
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

test('nothing is moved while the pointer is elsewhere', () => {
    assert.ok(Object.values(transforms(makeDrag(3, 1))).every(t => t == 'none'));
});
