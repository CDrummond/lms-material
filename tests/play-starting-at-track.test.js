'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

function load(file, name, globals) {
    const source = fs.readFileSync(path.join(js, file), 'utf8').replace(/\r\n/g, '\n');
    const start = source.indexOf('function ' + name + '(');
    assert.ok(start >= 0, name);
    const context = vm.createContext(globals || {});
    vm.runInContext(source.substring(start, source.indexOf('\n}', start) + 2), context);
    return context[name];
}

test('the marks are requested for lists of plugins only', () => {
    const isPluginList = load('server.js', 'isPluginList');
    assert.equal(isPluginList(['tidal', 'items', 0, 50, 'menu:tidal', 'item_id:2.0']), true);
    assert.equal(isPluginList(['favorites', 'items', 0, 50, 'want_url:1']), false);
    assert.equal(isPluginList(['tidal', 'playlist', 'play', 'menu:tidal']), false);
    assert.equal(isPluginList(['albums', 0, 50, 'tags:al']), false);
});

test('is offered for tracks that can be played with the rest of their list', () => {
    const can = load('browse-resp.js', 'canPlayListFromItem');
    assert.equal(can({ params: { item_id: '2.0.5', touchToPlay: '2.0.5' } }), true);
    assert.equal(can({ params: { item_id: '2.0.5', touchToPlay: '2.0.5', touchToPlaySingle: 1 } }), false);
    assert.equal(can({ params: { item_id: '1.1.1' } }), false);
    assert.equal(can({ params: ['track_id:5'] }), false);
    assert.equal(can({}), false);
});

test('plays the list at the position of the track', () => {
    const sent = [];
    const play = load('browse-functions.js', 'browsePlayListFromItem', {
        PLAY_ACTION: 0,
        browseBuildFullCommand: () => ({ command: ['tidal', 'playlist', 'play', 'menu:tidal', 'item_id:12552f81.2.0.15'] }),
        lmsCommand: (player, command) => { sent.push(command); return new Promise(() => {}); },
    });
    play({ playerId: () => 'player' }, {});
    assert.deepEqual([...sent[0]], ['tidal', 'playlist', 'play', 'menu:tidal', 'item_id:12552f81.2.0',
        'touchToPlay:1', 'touchToPlaySingle:1', 'playIndex:15']);
});
