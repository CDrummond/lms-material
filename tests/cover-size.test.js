// Run with: node --test tests/*.test.js
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const file = path.join(__dirname, '..', 'MaterialSkin', 'HTML', 'material', 'html', 'js', 'icon-mapping.js');

test('a cover keeps the size it was given', () => {
    const item = mapped({ icon: '/imageproxy/x/image.jpg', image: '/imageproxy/x/image_150x150_f.jpg' });
    assert.equal(item.image, '/imageproxy/x/image_150x150_f.jpg');
    assert.equal(item.icon, undefined);
});

test('an icon that is a picture is used as image', () => {
    const item = mapped({ icon: '/plugins/Radio/html/logo.png' });
    assert.equal(item.image, '/plugins/Radio/html/logo.png');
    assert.equal(item.icon, undefined);
});

function mapped(item) {
    const context = vm.createContext({ item, console });
    vm.runInContext(fs.readFileSync(file, 'utf8') + '\niconMap = { endsWith: {}, indexOf: {} }; mapIcon(item);', context);
    return item;
}
