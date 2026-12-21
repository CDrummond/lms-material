'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const JS = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');
const source = fs.readFileSync(path.join(JS, 'nowplaying-page.js'), 'utf8');
const customActionsSource = fs.readFileSync(path.join(JS, 'customactions.js'), 'utf8');
const start = source.indexOf('        updateCoverAction() {');
const end = source.indexOf('        emblemClicked() {', start);
assert.ok(start >= 0 && end > start, 'cover action methods missing');

const LIKE = {
    title: 'Like', filter: 'qobuz://',
    state: ['fav', 'state', '$URL'],
    lmscommand: ['fav', 'add', '$URL'],
    active: {title: 'Unlike', lmscommand: ['fav', 'remove', '$URL']}
};

test('the icon of the previous track stays until the state of the next one is known', async () => {
    const {view, play, answer} = setup();
    await play('qobuz://1');
    assert.equal(view.coverAction, undefined);
    await answer('qobuz://1', 1);
    assert.equal(view.coverAction.title, 'Unlike');

    await play('qobuz://2');
    assert.equal(view.coverAction.title, 'Unlike');
    await new Promise(resolve => setTimeout(resolve, 600)); // Longer than a menu waits
    assert.equal(view.coverAction.title, 'Unlike');

    await answer('qobuz://2', 0);
    assert.equal(view.coverAction.title, 'Like');
});

test('a click does not change the previous track', async () => {
    const {view, play, answer, commands} = setup();
    await play('qobuz://1');
    await answer('qobuz://1', 1);
    await play('qobuz://2');
    commands.length = 0;
    view.coverActionClicked();
    assert.deepEqual(commands, []);

    await answer('qobuz://2', 1);
    view.coverActionClicked();
    assert.deepEqual(commands, ['fav remove qobuz://2']);
});

test('the reply for a skipped track is ignored', async () => {
    const {view, play, answer} = setup();
    await play('qobuz://1');
    await answer('qobuz://1', 1);
    await play('qobuz://2');
    await play('qobuz://3');
    await answer('qobuz://2', 0);
    assert.equal(view.coverAction.title, 'Unlike');
    await answer('qobuz://3', 0);
    assert.equal(view.coverAction.title, 'Like');
});

test('the icon goes when there is none for the track, no state, or no large cover', async () => {
    for (const next of [
        ({play}) => play('file:///song.flac'),
        ({play, answer}) => play('qobuz://2').then(() => answer('qobuz://2', undefined)),
        ({play, answer}) => play('qobuz://2').then(() => answer('qobuz://2', new Error('closed'))),
        ({play}) => play(undefined)
    ]) {
        const context = setup();
        await context.play('qobuz://1');
        await context.answer('qobuz://1', 1);
        assert.equal(context.view.coverAction.title, 'Unlike');
        await next(context);
        assert.equal(context.view.coverAction, undefined);
    }
});

test('a like from a menu is shown at once, and a late reply from before it is ignored', async () => {
    const {view, play, answer, like} = setup();
    await play('qobuz://1');
    await answer('qobuz://1', 0);
    await play('qobuz://2');
    await like('qobuz://2');
    assert.equal(view.coverAction.title, 'Unlike');
    assert.equal(view.coverAction.track.url, 'qobuz://2');

    await answer('qobuz://2', 0);
    assert.equal(view.coverAction.title, 'Unlike');
});

test('a like for another track, e.g. from the queue, changes nothing', async () => {
    const {view, play, answer, like} = setup();
    await play('qobuz://1');
    await answer('qobuz://1', 0);
    await play('qobuz://2');
    await like('qobuz://3');
    assert.equal(view.coverAction.title, 'Like');
    assert.equal(view.coverAction.track.url, 'qobuz://1');
    await answer('qobuz://2', 0);
    assert.equal(view.coverAction.title, 'Like');
    assert.equal(view.coverAction.track.url, 'qobuz://2');
});

function setup() {
    const commands = [];
    const waiting = new Map();
    const context = vm.createContext({
        setTimeout,
        lmsOptions: {lang: 'en'},
        originalId: id => id,
        bus: {$emit: (name, ...args) => view.coverActionToggled(...args)},
        window: {console: {error() {}}, location: {hostname: 'lms'}},
        lmsCommand(playerId, command) {
            commands.push(command.join(' '));
            return 'state'==command[1]
                ? new Promise((resolve, reject) => waiting.set(command[2], {resolve, reject}))
                : Promise.resolve({data: {result: {}}});
        }
    });
    vm.runInContext(customActionsSource, context);
    const view = vm.runInContext('({' + source.slice(start, end) + '})', context);
    Object.assign(view, {
        customActions: [LIKE],
        coverAction: undefined,
        playerStatus: {current: {}},
        $store: {state: {player: {id: 'aa:bb', name: 'Kitchen'}, visibleMenus: new Set()}}
    });
    const settle = () => new Promise(setImmediate);

    return {
        view, commands,
        // No URL: as if the large cover was closed
        play(url) {
            view.playerStatus.current = {id: 'track_id:1', title: 'Song', url};
            view.coverActionKey = url ? 'aa:bb ' + url : undefined;
            view.updateCoverAction();
            return settle();
        },
        // As from a menu that opened before the state was known
        like(url) {
            const action = Object.assign({base: LIKE, pending: true}, LIKE);
            context.performCustomAction(action, view.$store.state.player, {id: 'track_id:1', title: 'Song', url});
            return settle();
        },
        answer(url, active) {
            const {resolve, reject} = waiting.get(url);
            active instanceof Error ? reject(active) : resolve({data: {result: {active}}});
            return settle();
        }
    };
}
