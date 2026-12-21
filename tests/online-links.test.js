'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const js = name => fs.readFileSync(path.join(__dirname, '..', 'MaterialSkin',
    'HTML', 'material', 'html', 'js', name), 'utf8');

test('a track of a service that has details for it links to these', () => {
    const { buildArtistLine, buildAlbumLine } = itemLinks();
    const track = { url: 'tidal://214426212.flc', artist: 'Kevin Morby', album: "Don't (Live)" };

    assert.match(buildArtistLine(track, 'queue'), /show_online\(event, 'tidal:214426212',39,'Kevin%20Morby', 'queue'\)">Kevin Morby</);
    assert.match(buildAlbumLine(track, 'queue'), /show_online\(event, 'tidal:214426212',40,'Don%27t%20%28Live%29', 'queue'\)">Don't \(Live\)</);
    assert.equal(buildArtistLine(track, 'queue', true), 'Kevin Morby');
    assert.equal(buildAlbumLine(track, 'queue', true), "Don't (Live)");
});

test('each of several artists is a link', () => {
    const { buildArtistLine } = itemLinks({ showAllArtists: true });
    const line = buildArtistLine({ url: 'qobuz://1.flac', artist: 'A', artists: ['A', 'B'] }, 'queue');
    assert.equal(line.match(/show_online/g).length, 2);
});

test("a service's track in the library links to the service where it is played, and to the library in its lists", () => {
    const { buildArtistLine, buildAlbumLine } = itemLinks();
    const track = { url: 'tidal://1.flc', artist: 'A', artist_id: 5, album: 'B', album_id: 6 };
    for (const page of ['queue', 'now-playing']) {
        assert.match(buildArtistLine(track, page), /show_online\(event, 'tidal:1',39,'A', '[a-z-]+',5\)/);
        assert.match(buildAlbumLine(track, page), /show_online\(event, 'tidal:1',40,'B', '[a-z-]+',6\)/);
    }
    assert.match(buildArtistLine(track, 'browse'), /show_artist\(event, 5,/);
    assert.match(buildAlbumLine(track, 'browse'), /showAlbum\(event, 6,5,/);
});

test('a local track links to the library', () => {
    const { buildArtistLine, buildAlbumLine } = itemLinks();
    const track = { url: 'file:///1.flac', artist: 'A', artist_id: 5, album: 'B', album_id: 6 };
    assert.match(buildArtistLine(track, 'queue'), /show_artist\(event, 5,/);
    assert.match(buildAlbumLine(track, 'queue'), /showAlbum\(event, 6,5,/);
});

test('anything else stays text', () => {
    const { buildArtistLine, buildAlbumLine } = itemLinks();
    for (const url of [undefined, 'http://radio/1.mp3', 'bandcamp://1.mp3', 'deezer://user/me/flow.dzr', 'tidal://album:1', "tidal://1');x('.flc"]) {
        assert.equal(buildArtistLine({ url, artist: 'A' }, 'queue'), 'A');
        assert.equal(buildAlbumLine({ url, album: 'B' }, 'queue'), 'B');
    }
    const mobile = itemLinks({}, true);
    assert.equal(mobile.buildArtistLine({ url: 'tidal://1.flc', artist: 'A' }, 'queue'), 'A');
    assert.equal(mobile.buildAlbumLine({ url: 'tidal://1.flc', album: 'B' }, 'queue'), 'B');
});

test('a composer is not in the details, so not a link', () => {
    const { buildArtistLine } = itemLinks();
    const line = buildArtistLine({ url: 'qobuz://1.flac', artist: 'A', composer: 'C' }, 'queue', false, undefined, false, true, false);
    assert.equal(line.match(/show_online/g).length, 1);
    assert.match(line, /^C /);
});

test("the details of a service's track link to the service, not to the library", () => {
    const track = { url: 'tidal://1.flc', artist: 'A', album: 'B' };
    const library = (title, params) => ({ title, type: 'playlist', menu: [1], actions: { go: { params } } });
    const text = title => ({ title, type: 'text', style: 'itemNoAction' });
    const links = (i, items) => {
        const context = itemLinks();
        context.linkOnlineDetails(items, context.onlineDetails(i));
        return items.map(item => item.onlineLink ? [item.onlineLink.act, item.onlineLink.name, item.onlineLink.libId] : undefined);
    };

    assert.deepEqual(links(track, [text('Play'), library('Artist: A', { mode: 'albums', artist_id: 5 }), text('Album: B'), text('Title: B')]),
        [undefined, [39, 'A', 5], [40, 'B', undefined], undefined]);
    assert.deepEqual(links(track, [text('Artiste : A'), text('Album : B')]), [[39, 'A', undefined], [40, 'B', undefined]]);
    assert.deepEqual(links({ ...track, album: 'A' }, [text('Artist: A'), text('Album: A'), text('Title: A')]),
        [[39, 'A', undefined], [40, 'A', undefined], undefined]);
    assert.deepEqual(links({ url: track.url }, [library('Artist: A', { mode: 'albums', artist_id: 5 }), library('Artist: C', { mode: 'albums', artist_id: 6 })]),
        [[39, 'A', 5], [39, 'C', 6]]);
    assert.deepEqual(links(track, [library('Composer: C', { mode: 'albums', artist_id: 7, role_id: 'COMPOSER' }),
        library('Genre: G', { mode: 'artists', genre_id: 1 }), library('Year: 1975', { mode: 'albums', year: 1975 })]), [undefined, undefined, undefined]);
});

test('only a track of a service that has details for it links from its own', () => {
    const { onlineDetails } = itemLinks();
    assert.equal(onlineDetails({ url: 'tidal://1.flc', artist: 'A' }).track, 'tidal:1');
    assert.equal(onlineDetails({ url: 'file:///1.flac', artist: 'A' }), undefined);
    assert.equal(onlineDetails({ id: 'track_id:1' }), undefined);
});

test("Now Playing's table of a track links like the track itself", () => {
    const entry = nowplayingArtistEntry();
    assert.match(entry({ url: 'tidal://1.flc', artist: 'A', artist_id: 5 }, 'artist', 'ARTIST'), /show_online\(event, 'tidal:1',39,'A', 'now-playing-info',5\)/);
    assert.equal(entry({ url: 'tidal://1.flc', artists: ['A', 'B'], artist_ids: [5, 6] }, 'artist', 'ARTIST').match(/show_online/g).length, 2);
    assert.match(entry({ url: 'tidal://1.flc', composer: 'C', composer_id: 7 }, 'composer', 'COMPOSER'), /nowplayingBrowse\('COMPOSER', 7,/);
    assert.match(entry({ url: 'file:///1.flac', artist: 'A', artist_id: 5 }, 'artist', 'ARTIST'), /nowplayingBrowse\('ARTIST', 5,/);
});

function nowplayingArtistEntry() {
    const context = itemLinks();
    const match = js('nowplaying-functions.js').replace(/\r\n/g, '\n').match(/function nowplayingArtistEntry\([\s\S]*?\n\}\n/);
    assert.ok(match, 'nowplayingArtistEntry not found in nowplaying-functions.js');
    context.NP_INFO = 'now-playing-info';
    vm.runInContext(match[0], context);
    return context.nowplayingArtistEntry;
}

function itemLinks(lmsOptions = {}, isMobile = false) {
    const context = vm.createContext({ lmsOptions, IS_MOBILE: isMobile, SEPARATOR: ' \u2022 ', GOTO_ARTIST_ACTION: 39, GOTO_ALBUM_ACTION: 40,
        LMS_TRACK_DETAILS: new Set(['deezer', 'qobuz', 'tidal']), checkRemoteTitle: () => undefined,
        isEmpty: s => undefined==s || s.length<1,
        addPart: (line, part) => line ? line + ' \u2022 ' + part : part });
    vm.runInContext(js('itemlinks.js'), context);
    return context;
}
