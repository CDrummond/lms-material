'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'browse-page.js'),
    'utf8').replace(/\r\n/g, '\n');
const methods = source.match(/        autoExpand\(\) \{[\s\S]*?(?=\n        playerId\(\))/);
assert.ok(methods, 'autoExpand and autoClick not found');

test('expand opens the named item even if home rows were added before it', () => {
    const timers = [], clicked = [];
    const context = vm.createContext({ queryParams: { expand: ['Apps', 'TIDAL'] }, setTimeout: (f, ms) => ms < 1000 && timers.push(f) });
    const view = vm.runInContext('({' + methods[0] + '})', context);
    view.playerId = () => 'player';
    view.top = [{ title: 'My Music' }, { title: 'Apps' }];
    view.items = view.top;

    view.autoExpand(); // browseClick is in a script that is not loaded yet
    assert.equal(timers.length, 1);

    context.browseClick = (v, item, index) => clicked.push([item.title, index]);
    view.items = [{ title: 'New Music', header: true }, { title: 'An album' }].concat(view.top);
    timers[0]();
    assert.deepEqual(clicked, [['Apps', 3]]);
    assert.deepEqual([...context.queryParams.expand], ['TIDAL']);
});

test('expand waits for the player', () => {
    const timers = [], clicked = [];
    const context = vm.createContext({ queryParams: { expand: ['Apps'] }, setTimeout: (f, ms) => ms < 1000 && timers.push(f),
        browseClick: (v, item) => clicked.push(item.title) });
    const view = vm.runInContext('({' + methods[0] + '})', context);
    let player = '';
    view.playerId = () => player;
    view.top = view.items = [{ title: 'Apps' }];

    view.autoExpand();
    assert.deepEqual(clicked, []);
    player = 'player';
    timers[0]();
    assert.deepEqual(clicked, ['Apps']);
});
