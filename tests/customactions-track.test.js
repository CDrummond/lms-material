'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', 'customactions.js'), 'utf8');

const PLAYER = {id: 'aa:bb', name: 'Kitchen'};
const QOBUZ_TRACK = {id: 'track_id:-1', title: 'A Plea', url: 'qobuz://123.flac'};
const LOCAL_TRACK = {id: 'track_id:7', title: 'Song', url: 'file:///music/song.flac'};

const LIKE = {
    title: 'Like', filter: 'qobuz://',
    state: ['fav', 'state', 'url:$URL'],
    lmscommand: ['fav', 'add', 'url:$URL'],
    active: {title: 'Unlike', lmscommand: ['fav', 'remove', 'url:$URL']}
};

// The titles in the track's menu, and the commands sent for opening it and choosing the first custom action
async function openMenu(track, reply) {
    const commands = [];
    const context = vm.createContext({
        lmsOptions: {lang: 'en'},
        originalId: id => id,
        window: {console: {error() {}}, location: {hostname: 'lms'}},
        async lmsCommand(playerId, command) {
            commands.push(command.join(' '));
            return {data: {result: 'state'==command[1] ? await reply() : {}}};
        }
    });
    vm.runInContext(source, context);
    context.pluginCustomActions = {'queue-track': [LIKE, {title: 'Always', lmscommand: ['other']}]};
    const actions = await context.getTrackCustomActions('queue-track', PLAYER, track);
    context.performCustomAction(actions[0], PLAYER, track);
    return {titles: Array.from(actions, act => act.title), commands};
}

test('the reply to the state command picks the form', async () => {
    assert.deepEqual(await openMenu(QOBUZ_TRACK, async () => ({active: 1})),
        {titles: ['Unlike', 'Always'], commands: ['fav state url:qobuz://123.flac', 'fav remove url:qobuz://123.flac']});
    assert.deepEqual(await openMenu(QOBUZ_TRACK, async () => ({active: 0})),
        {titles: ['Like', 'Always'], commands: ['fav state url:qobuz://123.flac', 'fav add url:qobuz://123.flac']});
});

test('an action for other tracks is neither shown nor asked for its state', async () => {
    assert.deepEqual(await openMenu(LOCAL_TRACK), {titles: ['Always'], commands: ['other']});
});

test('only the action without a known state is left out', async () => {
    for (const reply of [async () => ({}), async () => { throw new Error('timeout'); }]) {
        assert.deepEqual((await openMenu(QOBUZ_TRACK, reply)).titles, ['Always']);
    }
});
