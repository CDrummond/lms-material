'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'playerlist-dialog.js');

// Execute the actual function, not a copy of it.
const source = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
const match = source.match(/^function playerListDragPosition\([\s\S]*?\n\}$/m);
assert.ok(match, 'playerListDragPosition not found');
const context = vm.createContext({});
vm.runInContext(match[0], context);

test('a player can only be dropped within the rows of its kind', () => {
    const position = y => context.playerListDragPosition(100, 40, 3, y);
    assert.deepEqual([99, 100, 139, 140, 219, 220].map(position), [undefined, 0, 0, 1, 2, undefined]);
});

test('the position follows the scrolled list', () => {
    assert.equal(context.playerListDragPosition(-60, 40, 5, 100), 4);
});
