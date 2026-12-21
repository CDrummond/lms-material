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
    const toggled = [];
    const context = vm.createContext({
        setTimeout,
        lmsOptions: {lang: 'en'},
        originalId: id => id,
        bus: {$emit: (name, action, item, active) => toggled.push({name, action, url: item.url, active})},
        window: {console: {error() {}}, location: {hostname: 'lms'}},
        async lmsCommand(playerId, command) {
            commands.push(command.join(' '));
            return {data: {result: 'state'==command[1] ? await reply() : {}}};
        }
    });
    vm.runInContext(source, context);
    context.pluginCustomActions = {'queue-track': [LIKE, {title: 'Always', lmscommand: ['other']}]};
    const actions = await context.getTrackCustomActions(context.getCustomActions('queue-track', false), PLAYER, track);
    context.performCustomAction(actions[0], PLAYER, track);
    await new Promise(setImmediate);
    return {titles: Array.from(actions, act => act.title), commands, actions, toggled, context};
}

test('the reply to the state command picks the form', async () => {
    for (const [active, title, command] of [[0, 'Like', 'add'], [1, 'Unlike', 'remove']]) {
        const {titles, commands, actions} = await openMenu(QOBUZ_TRACK, async () => ({active}));
        assert.deepEqual(titles, [title, 'Always']);
        assert.deepEqual(commands, ['fav state url:qobuz://123.flac', `fav ${command} url:qobuz://123.flac`]);
        assert.equal(actions[0].titles, 'Like\nUnlike');
    }
});

test('an action for other tracks is neither shown nor asked for its state', async () => {
    const {titles, commands} = await openMenu(LOCAL_TRACK);
    assert.deepEqual(titles, ['Always']);
    assert.deepEqual(commands, ['other']);
});

test('an action has its first form until its state is known', async () => {
    let answer;
    const {titles, actions} = await openMenu(QOBUZ_TRACK, () => new Promise(resolve => { answer = resolve; }));
    assert.deepEqual(titles, ['Like', 'Always']);

    answer({active: 1});
    await new Promise(setImmediate);
    assert.equal(actions[0].title, 'Unlike');
    assert.equal(actions[0].titles, 'Like\nUnlike');
});

test('an action without an answer keeps its first form', async () => {
    for (const reply of [async () => ({}), async () => { throw new Error('closed'); }]) {
        const {titles} = await openMenu(QOBUZ_TRACK, reply);
        assert.deepEqual(titles, ['Like', 'Always']);
    }
});

test('a performed action with two forms is announced, and can be switched to the other form and back', async () => {
    const {actions, toggled, context} = await openMenu(QOBUZ_TRACK, async () => ({active: 1}));
    assert.equal(toggled.length, 1);
    assert.equal(toggled[0].name, 'trackActionToggled');
    assert.equal(toggled[0].action, actions[0]);
    assert.equal(toggled[0].url, QOBUZ_TRACK.url);
    assert.equal(toggled[0].active, 0);

    for (const [active, title, command] of [[0, 'Like', 'add'], [1, 'Unlike', 'remove']]) {
        context.setActionForm(actions[0], active);
        assert.equal(actions[0].title, title);
        assert.equal(actions[0].lmscommand[1], command);
        assert.equal(actions[0].pending, false);
    }
});

test('an action performed before its state is known is announced as active', async () => {
    let answer;
    const {commands, toggled} = await openMenu(QOBUZ_TRACK, () => new Promise(resolve => { answer = resolve; }));
    assert.equal(commands[1], 'fav add url:qobuz://123.flac');
    answer({active: 1});
    await new Promise(setImmediate);
    assert.deepEqual(toggled.map(t => t.active), [1]);
});

test('an action with one form is not announced', async () => {
    const {toggled} = await openMenu(LOCAL_TRACK);
    assert.deepEqual(toggled, []);
});
