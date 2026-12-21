'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = name => fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', name), 'utf8').replace(/\r\n/g, '\n');

const ONLINE_ALBUM = 301;
const ACTIONS = { more: { cmd: 'more' }, artist: {}, album: {} };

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

test('the album of a track is found, even if it has the name of the artist', () => {
    const { browseArtistEntries, browseAlbumEntries } = functions();
    const titles = (find, entries, subtitle) => [...find(entries, subtitle)].map(a => a.title);
    const details = (artist, album) => [{ title: 'Artist: ' + artist }, { title: 'Album: ' + album, stdItem: ONLINE_ALBUM }];
    for (const [artist, album] of [['Sonic Youth', 'Daydream Nation (Deluxe Edition)'], ['Weezer', 'Weezer'], ['A - B', 'Live - Part 1'], ['A', 'Hits (1975)']]) {
        assert.deepEqual(titles(browseArtistEntries, details(artist, album), artist + ' - ' + album), [artist]);
        assert.deepEqual(titles(browseAlbumEntries, details(artist, album), artist + ' - ' + album), [album]);
    }
    const tidal = [{ title: 'Album: Goo', actions: { go: { params: { type: 'album' } } } }, { title: 'Artist: Goo', actions: { go: { params: { type: 'artist' } } } }];
    assert.deepEqual([...browseArtistEntries(tidal, 'Goo')].map(a => a.entry), [tidal[1]]);
    assert.deepEqual([...browseAlbumEntries(tidal, 'Goo')], []); // Not shown, so a click is for the artist
    assert.deepEqual([...browseAlbumEntries(tidal)].map(a => a.entry), [tidal[0]]);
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
    assert.equal(isLink({ ...item, type: 'audio', saveableTrack: true, actions: { more: {} } }), true);
    assert.equal(isLink({ ...item, type: 'audio', saveableTrack: true, actions: {} }), false);
    assert.equal(isLink({ ...item, type: 'audio', saveableTrack: true }), false);
});

test('the menu entry comes first after the entries to play', () => {
    const add = functions().browseAddGotoArtist;
    const menu = ['play', 'add', '-', 'fav', '-', 'more'];

    assert.deepEqual([...add({ menu })], ['play', 'add', '-', 'artist', 'fav', '-', 'more']);
    assert.deepEqual([...add({ menu: ['play'] })], ['play', '-', 'artist']);
    assert.deepEqual([...add({ menu, saveableTrack: true, subtitle: 'Artist' })], ['play', 'add', '-', 'artist', 'album', 'fav', '-', 'more']);
    assert.deepEqual([...add({ menu, saveableTrack: true, subtitle: 'Artist' }, { stdItem: ONLINE_ALBUM })], ['play', 'add', '-', 'artist', 'fav', '-', 'more']);
    assert.equal(menu.length, 6);
});

test('the artist of the library has the same name, not just the words of it', () => {
    const find = functions().browseFindArtist;
    const artists = [{ id: 1, artist: 'Kevin Robert Morby' }, { id: 2, artist: 'Kevin Morby' }, { id: 3, artist: 'RADAU!' }];
    assert.equal(find(artists, 'Kevin Morby').id, 2);
    assert.equal(find(artists, 'Radau!').id, 3);
    assert.equal(find(artists, 'Morby'), undefined);
    assert.equal(find(undefined, 'Morby'), undefined);
});

test('an artist is recognized by its type, or by the parameters for its details', () => {
    const isArtist = functions().browseIsOnlineArtist;
    assert.equal(isArtist({ stdItem: ONLINE_ALBUM - 1 }), true);
    assert.equal(isArtist({ actions: { more: { params: { type: 'artist', id: 1 } } } }), true);
    assert.equal(isArtist({ actions: { more: { params: { type: 'album', id: 1 } } } }), false);
    assert.equal(isArtist({ actions: { go: {} } }), false);
    assert.equal(isArtist({ stdItem: ONLINE_ALBUM }), false);
});

function artistEntries() {
    return functions().browseArtistEntries;
}

function functions() {
    const source = js('browse-functions.js');
    const context = vm.createContext({ ACTIONS, DIVIDER: '-', MORE_ACTION: 'more', GOTO_ARTIST_ACTION: 'artist', GOTO_ALBUM_ACTION: 'album',
        STD_ITEM_ONLINE_ARTIST: ONLINE_ALBUM - 1, STD_ITEM_ONLINE_ALBUM: ONLINE_ALBUM });
    for (const name of ['browseAddGotoArtist', 'browseArtistEntries', 'browseAlbumEntries', 'browseIsAlbumEntry', 'browseNamedEntries', 'browseFindArtist', 'browseIsOnlineArtist']) {
        const match = source.match(new RegExp('function ' + name + '\\([\\s\\S]*?\\n\\}\\n'));
        assert.ok(match, name + ' not found in browse-functions.js');
        vm.runInContext(match[0], context);
    }
    return context;
}

function isOnlineItemWithArtist() {
    const match = js('browse-page.js').match(/        isOnlineItemWithArtist\(item\) \{[\s\S]*?\n        \},\n/);
    assert.ok(match, 'isOnlineItemWithArtist not found in browse-page.js');
    return vm.runInNewContext('({' + match[0] + '})', { STD_ITEM_ONLINE_ALBUM: ONLINE_ALBUM, SECTION_FAVORITES: 'fav', MORE_ACTION: 'more', ACTIONS }).isOnlineItemWithArtist;
}
