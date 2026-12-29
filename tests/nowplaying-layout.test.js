'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', 'nowplaying-page.js'), 'utf8');
const component = vm.runInNewContext(source + '\nlmsNowPlaying', {
    Vue: {component: (name, options) => options},
    document: {addEventListener() {}},
    window: {innerHeight: 900}, LMS_MIN_NP_LARGE_INFO_HEIGHT: 250
});

test('shrinking keeps expanded Now Playing open over the previous page', () => {
    const view = setup('browse');
    view.largeView = true;
    view.changeLayout(false);
    assert.equal(view.$store.state.page, 'now-playing');
    assert.equal(view.$store.state.prevPage, 'browse');
    assert.equal(view.largeView, false);
});

test('widening expands Now Playing, but closing it survives the next resize', () => {
    const view = setup('now-playing', 'queue');
    view.changeLayout(true);
    assert.equal(view.largeView, true);
    view.largeView = false;
    view.changeLayout(false);
    assert.equal(view.$store.state.page, 'queue');
});

test('track information uses the mobile Now Playing page without expanding the desktop bar', () => {
    const view = setup('browse');
    view.info.show = true;
    view.changeLayout(false);
    assert.equal(view.$store.state.page, 'now-playing');
    view.changeLayout(true);
    assert.equal(view.largeView, false);
});

test('switching layouts leaves other mobile pages alone', () => {
    const view = setup('queue');
    view.changeLayout(true);
    assert.equal(view.largeView, false);
    view.changeLayout(false);
    assert.equal(view.$store.state.page, 'queue');
});

function setup(page, prevPage = 'browse') {
    const state = {page, prevPage};
    return {
        largeView: false, info: {show: false}, controlBar() {},
        $store: {state, commit(name, value) {
            assert.equal(name, 'setPage');
            if (value != state.page) {
                state.prevPage = state.page;
                state.page = value;
            }
        }},
        changeLayout: component.watch['$store.state.desktopLayout']
    };
}
