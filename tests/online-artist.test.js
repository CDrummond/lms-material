'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = name => fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', name), 'utf8').replace(/\r\n/g, '\n');

const ONLINE_ALBUM = 301;
const PLAY = 0;
const MORE = 1;

test('every artist of the album that its details have an entry for is found', () => {
    const artists = (entries, subtitle) => [...artistEntries()(entries, subtitle)].map(a => a.title);
    const details = [
        { title: 'One Song' },
        { title: 'Artist: Yaya Bey' },
        { title: 'Artiste : Tyler, The Creator' },
        { title: 'Credits' },
        { title: 'Music Label: Some Label' },
        { title: 'Genre: Rock', type: 'text' },
    ];
    assert.deepEqual(artists(details, 'Yaya Bey'), ['Yaya Bey']);
    assert.deepEqual(artists(details, 'Yaya Bey (1975)'), ['Yaya Bey']);
    assert.deepEqual(artists(details, 'Tyler, The Creator, Yaya Bey (2026)'), ['Yaya Bey', 'Tyler, The Creator']);
    assert.deepEqual(artists(details, 'Bey'), []);
    assert.deepEqual(artists(details, 'Rock'), []);
});

test('an artist that is also the label is only listed once', () => {
    const entries = [{ title: 'Artist: Own Label', id: 'a' }, { title: 'Music Label: Own Label', id: 'b' }];
    assert.deepEqual([...artistEntries()(entries, 'Own Label')].map(a => a.id), ['a']);
});

test('the subtitle is a link for albums, and for tracks that have details', () => {
    const isLink = isOnlineItemWithArtist();
    const item = { slimbrowse: true, type: 'playlist', subtitle: 'Artist', params: { item_id: '5.0' } };
    const album = { ...item, stdItem: ONLINE_ALBUM };

    assert.equal(isLink(album), true);
    assert.equal(isLink({ ...album, subtitle: undefined }), false);
    assert.equal(isLink({ ...album, subtitle: '1975' }), false);
    assert.equal(isLink({ ...album, section: 'fav' }), false);
    assert.equal(isLink(item), false); // Could be a playlist, or a mix
    assert.equal(isLink({ ...item, type: 'audio' }), false);
    assert.equal(isLink({ ...item, type: 'audio', saveableTrack: true, menu: [PLAY, MORE] }), true);
    assert.equal(isLink({ ...item, type: 'audio', saveableTrack: true, menu: [PLAY] }), false);
});

test('the menu entry comes first after the entries to play', () => {
    const match = js('browse-functions.js').match(/function browseAddGotoArtist\([\s\S]*?\n\}\n/);
    assert.ok(match, 'browseAddGotoArtist not found in browse-functions.js');
    const add = vm.runInNewContext('(' + match[0] + ')', { DIVIDER: '-', GOTO_ARTIST_ACTION: 'artist' });
    const menu = ['play', 'add', '-', 'fav', '-', 'more'];

    assert.deepEqual([...add(menu)], ['play', 'add', '-', 'artist', 'fav', '-', 'more']);
    assert.deepEqual([...add(['play'])], ['play', '-', 'artist']);
    assert.equal(menu.length, 6);
});

function artistEntries() {
    const match = js('browse-functions.js').match(/function browseArtistEntries\([\s\S]*?\n\}\n/);
    assert.ok(match, 'browseArtistEntries not found in browse-functions.js');
    return vm.runInNewContext('(' + match[0] + ')');
}

function isOnlineItemWithArtist() {
    const match = js('browse-page.js').match(/        isOnlineItemWithArtist\(item\) \{[\s\S]*?\n        \},\n/);
    assert.ok(match, 'isOnlineItemWithArtist not found in browse-page.js');
    return vm.runInNewContext('({' + match[0] + '})', { STD_ITEM_ONLINE_ALBUM: ONLINE_ALBUM, SECTION_FAVORITES: 'fav', MORE_ACTION: MORE }).isOnlineItemWithArtist;
}
