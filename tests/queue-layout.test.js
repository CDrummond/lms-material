'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', 'queue-page.js'), 'utf8');
const component = vm.runInNewContext(source.slice(source.indexOf('var lmsQueue = Vue.component')) + '\nlmsQueue', {
    Vue: {component: (name, options) => options}
});

test('an open overlay becomes the queue page, not Browse', () => {
    const view = setup('browse', true);
    view.resize(false);
    assert.equal(view.state.page, 'queue');
    view.state.page = 'browse';
    view.resize(true);
    assert.equal(view.state.showQueue, false);
});

test('the queue page opens the desktop queue and respects closing it', () => {
    const view = setup('queue', false);
    view.resize(true);
    assert.equal(view.state.showQueue, true);
    view.state.showQueue = false;
    view.resize(false);
    assert.equal(view.state.page, 'browse');
});

test('an already visible queue skips the slide until it is closed', () => {
    for (const shown of [false, true]) {
        const view = setup('queue', shown);
        view.resize(true);
        assert.equal(view.viewElement.style.animationDuration, '0s');
        component.watch['$store.state.showQueue'].call(view, false);
        assert.equal(view.viewElement.style.animationDuration, '');
    }
});

test('a side-by-side queue does not replace Browse or lose its pin', () => {
    const view = setup('browse', true, true);
    view.resize(false);
    assert.equal(view.state.page, 'browse');
    view.resize(true);
    assert.equal(view.state.showQueue, true);
});

test('a pinned queue is an overlay once the desktop gets too narrow', () => {
    const view = setup('browse', true, true);
    view.windowWide = 1;
    view.resize(false);
    assert.equal(view.state.page, 'queue');
});

test('a queue behind Now Playing does not take over the mobile page', () => {
    const view = setup('now-playing', true);
    view.nowPlayingExpanded = true;
    view.resize(false);
    assert.equal(view.state.page, 'now-playing');
});

function setup(page, showQueue, pinQueue = false) {
    const state = {page, showQueue, pinQueue};
    return {
        state, windowWide: 2, viewElement: {style: {}}, visibilityToggled() {},
        get pinQueue() { return component.computed.pinQueue.call(this); },
        $store: {state, commit(name, value) {
            if (name == 'setPage') state.page = value;
            else if (name == 'setShowQueue') state.showQueue = value;
            else assert.fail(name);
        }},
        resize(desktop) {
            state.desktopLayout = desktop;
            component.watch['$store.state.desktopLayout'].call(this, desktop);
        }
    };
}
