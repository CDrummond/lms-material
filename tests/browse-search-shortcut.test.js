'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js');

// Execute the actual code of the shortcut, not a copy of it.
const functions = fs.readFileSync(path.join(js, 'browse-functions.js'), 'utf8').replace(/\r\n/g, '\n');
const page = fs.readFileSync(path.join(js, 'browse-page.js'), 'utf8').replace(/\r\n/g, '\n');
const helper = functions.match(/^function browseHasCurrentAction\([\s\S]*?\n\}$/m);
const condition = page.match(/\} else if \((.*)\) \{\n\s*this\.itemAction\(SEARCH_LIST_ACTION\);/);

function searchesList(currentActions) {
    const context = vm.createContext({ SEARCH_LIST_ACTION: 64, view: { currentActions } });
    return !!vm.runInContext((helper ? helper[0] : '') + ';(function() { return ' + condition[1] + '; }).call(view)', context);
}

test('the shortcut searches a list that offers "Search within list"', () => {
    assert.equal(searchesList([{ action: 64, weight: 5 }]), true);
    assert.equal(searchesList([{ action: 10, weight: 0 }, { action: 64, weight: 5 }]), true);
});

test('the shortcut does nothing in a list without that action', () => {
    assert.equal(searchesList([]), false);
    assert.equal(searchesList([{ action: 10, weight: 0 }]), false);
});
