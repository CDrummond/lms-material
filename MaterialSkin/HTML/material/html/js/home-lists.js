/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

// Lists the user has put on the home screen as a row, from the list itself. Like a pinned item, such a
// row is the command that fetches the list, so plugins don't have to register anything. Its ID is in the store's
// detailedHomeItems, with those of the other rows; the rest is here:
//   title, icon, svg - for the heading
//   from             - titles of the screens that led to it, if there is no path
//   image            - cover of the list itself, for items that have none
//   command, params  - fetch the list
//   path             - titles of the menu entries that lead to the list, if params has an item_id. That is just the
//                      position of each entry in its menu ("1.0.2"), so the titles are needed to notice when a plugin's
//                      menu has changed, and to find the list again.
const HOME_LIST_PREFIX = "list_";

const MAX_HOME_LIST_REQUESTS = 4;        // At once, while there are lists on screen to refresh
const MAX_HIDDEN_HOME_LIST_REQUESTS = 2; // ...and for the others
const HOME_LIST_TIMEOUT = 30000;         // Some plugins never answer if they don't know an item_id
const HOME_ROW_HEIGHT = 250;             // Roughly, for rows that are not there yet
const HOME_DRAW_DELAY = 200;             // ms to wait for more rows

const HOME_LIST_LOOPS = ["albums", "artists", "titles", "playlists", "playlisttracks"]; // Of responses for library lists

// My Music entries (IDs of LMS's browse modes) that Material has a row for already.
const MY_MUSIC_HOME_ROWS = {
    myMusicNewMusic:              "new",
    myMusicRecentlyChangeAlbums:  "changed",
    myMusicRandomAlbums:          "random",
    myMusicPopularAlbums:         "popular",
    myMusicTopArtists:            "artists_popular",
    myMusicNewArtists:            "artists_new",
    myMusicRecentlyPlayedArtists: "artists_recentlyplayed",
    myMusicPlaylists:             "playlists"
};

var homeLists = {};
var homeListResults = {}; // Last response for each, to show until the new one arrives.
var homeDraw = {timer:undefined, draw:undefined};
try {
    homeLists = JSON.parse(getLocalStorageVal('homeLists', '{}'));
} catch (e) {
}

function saveHomeLists() {
    setLocalStorageVal('homeLists', JSON.stringify(homeLists));
}

// Forget the lists that are no longer shown.
function pruneHomeLists(shown) {
    let gone = Object.keys(homeLists).filter(id => shown.indexOf(id)<0);
    for (let i=0, len=gone.length; i<len; ++i) {
        delete homeLists[gone[i]];
        delete homeListResults[gone[i]];
    }
    if (gone.length>0) {
        saveHomeLists();
    }
}

// As with pinning, which changes the home screen as well.
function allowHomeListChanges() {
    return !queryParams.party && (!LMS_KIOSK_MODE || !HIDE_FOR_KIOSK.has(PIN_ACTION));
}

// What the toolbar, or the menu, of the current list offers: ADD_HOME_LIST_ACTION, REMOVE_HOME_LIST_ACTION, or undefined.
function homeListAction(view) {
    if (view.isTop || !view.current || undefined==view.current.id || !allowHomeListChanges()) {
        return undefined;
    }
    let shown = view.$store.state.detailedHomeItems;
    let row = homeRowOfCurrentList(view);
    if (undefined!=row) {
        return shown.indexOf(row)>=0 ? REMOVE_HOME_LIST_ACTION : ADD_HOME_LIST_ACTION;
    }
    return canBeHomeList(view) ? ADD_HOME_LIST_ACTION : undefined;
}

// ID of the row that already exists for the current list.
function homeRowOfCurrentList(view) {
    let id = ""+view.current.id;
    if (id.startsWith(MUSIC_ID_PREFIX) && id.substring(MUSIC_ID_PREFIX.length) in MY_MUSIC_HOME_ROWS) {
        return DETAILED_HOME_STD_PREFIX+MY_MUSIC_HOME_ROWS[id.substring(MUSIC_ID_PREFIX.length)];
    }
    if (TOP_FAVORITES_ID==id) {
        return view.$store.state.sortFavorites ? undefined : DETAILED_HOME_STD_PREFIX+"favorites";
    }
    if (view.$store.state.detailedHomeItems.indexOf(id)>=0) { // Opened from its row
        return id;
    }
    if (!view.command || view.command.itemId!=id) {
        return undefined;
    }
    let key = homeListKey(homeListCommand(view.command));
    return Object.keys(homeLists).find(l => homeListKey(homeLists[l])==key);
}

// Only lists that can be played as a whole, so no menus. Albums can be pinned, or added to favorites.
function canBeHomeList(view) {
    // Can't add standard LMS library items to homescreen as IDs will change with a clear scan.
    if (undefined!=view.current.stdItem && view.current.stdItem<STD_ITEM_ONLINE_ARTIST) {
        return false;
    }
    let command = view.command;
    let id = ""+view.current.id;
    if (!command || command.itemId!=id || command.ismore || command.command.length<1 || "material-skin"==command.command[0] ||
        id.startsWith(TOP_ID_PREFIX) || id.startsWith(SEARCH_ID_PREFIX) || STD_ITEM_MAI==view.current.stdItem || view.items.length<1) {
        return false;
    }
    return (view.tbarActions.indexOf(PLAY_ACTION)>=0 || view.tbarActions.indexOf(PLAY_ALL_ACTION)>=0) && !isAlbum(view) && !isTemporaryList(command);
}

// An item_id can start with an ID made up by the plugin. E.g. with older versions of the TIDAL plugin what is opened from
// a track's "Artist" entry is "02517e570001.1", and that is the second entry of whatever the player has opened last.
function isTemporaryList(command) {
    return homeListCommand(command).params.some(p => /^item_id:[0-9a-f]{8}/i.test(p));
}

// Plugins don't tell whether a list is an album, but then all of its tracks have the same cover.
function isAlbum(view) {
    if ((""+view.current.id).startsWith("album_id:")) {
        return true;
    }
    // There can be other entries as well, e.g. Qobuz has the artist, credits, etc.
    let tracks = view.items.filter(i => "audio"==i.type || "itemplay"==i.style);
    return tracks.length>0 && !view.items.some(i => "playlist"==i.type) && new Set(tracks.map(i => i.image)).size==1;
}

async function addHomeList(view) {
    let row = homeRowOfCurrentList(view);
    if (undefined==row) {
        let list = homeListCommand(view.command);
        let title = stripLinkTags(view.headerTitle);
        list.from = view.history.slice(1).map(h => stripLinkTags(h.headerTitle)).concat([title]);
        let svg = (getEmblem(list.command[0]+":") || {}).name;
        list.path = await homeListPath(view, list);
        if (undefined!=list.path && list.path.some(t => !t)) { // Would not be found again
            bus.$emit('showError', undefined, i18n("This list cannot be shown on the home screen"));
            return;
        }
        list.title = homeListTitle(list, title);
        list.icon = undefined==svg ? "music_note" : undefined;
        list.svg = svg;
        list.image = view.currentItemImage || view.current.image;
        row = HOME_LIST_PREFIX+Date.now().toString(36);
        homeLists[row] = list;
        saveHomeLists();
    }
    view.$store.commit('setDetailedHomeItems', view.$store.state.detailedHomeItems.filter(r => r!=row).concat([row]));
    bus.$emit('showMessage', i18n("Added to home screen"));
}

// "Albums" alone does not say much
function homeListTitle(list, title) {
    if (undefined==list.path) {
        return title;
    }
    // With an id, e.g. of a TIDAL artist, the menu starts there. So its name is not in the path.
    let titles = list.path.length<2 && list.params.some(p => p.startsWith("id:")) ? list.from : namedSearches(list);
    return titles.length>1 ? titles.slice(-2).join(SEPARATOR) : title;
}

// The path, but with the text that was searched for instead of e.g. "New search". It is in the item_id, as in "7_zappa.2"
function namedSearches(list) {
    let positions = homeListPositions(list);
    return list.path.map((t, i) => positions[i].includes("_") ? decodeURIComponent(positions[i].replace(/^[^_]*_/, "")) : t);
}

function removeHomeList(view) {
    let row = homeRowOfCurrentList(view);
    view.$store.commit('setDetailedHomeItems', view.$store.state.detailedHomeItems.filter(r => r!=row));
    bus.$emit('showMessage', i18n("Removed from home screen"));
}

// Copy of a view's command, without what is only valid for, or added by, the current visit.
function homeListCommand(command) {
    return {
        command: command.command.slice(),
        // An item_id can start with the ID of a browse session, which LMS forgets.
        params: command.params.filter(p => !(""+p).startsWith("features:")).map(p => (""+p).replace(/^item_id:[0-9a-f]{8}\./, "item_id:"))
    };
}

function homeListKey(list) {
    return JSON.stringify([list.command, list.params.slice().sort()]);
}

function homeListPositions(list) {
    let param = list.params.find(p => p.startsWith("item_id:"));
    return undefined==param ? [] : param.substring("item_id:".length).split(".");
}

// Titles of entries in one of the menus that lead to a list.
async function homeListMenu(view, list, positions, start, count) {
    let params = list.params.filter(p => !/^(item_id|search):/.test(p));
    if (positions.length>0) {
        params.push("item_id:"+positions.join("."));
    }
    let {data} = await lmsCommand(view.playerId(), list.command.concat([start, count], params), undefined, HOME_LIST_TIMEOUT);
    let items = data && data.result && data.result.item_loop ? data.result.item_loop : [];
    return items.map(i => (""+(i.text || i.name || "")).split(/\r?\n/)[0]);
}

// Titles of the menu entries that lead to a list.
async function homeListPath(view, list) {
    let positions = homeListPositions(list);
    if (positions.length<1) {
        return undefined;
    }
    let titles = await Promise.all(positions.map((p, i) => homeListMenu(view, list, positions.slice(0, i), parseInt(p), 1)));
    return titles.map(t => t[0]);
}

// Follow the titles from the top of the menu, and update the list's position. Returns false if it is no longer there.
async function findHomeList(view, list) {
    let positions = homeListPositions(list);
    let found = [];
    for (let i=0, len=positions.length; i<len; ++i) {
        let titles = await homeListMenu(view, list, found, 0, LMS_BATCH_SIZE);
        let pos = parseInt(positions[i]);
        if (titles[pos]!=list.path[i]) {
            pos = titles.indexOf(list.path[i]);
            if (pos<0) {
                return false;
            }
        }
        found.push(positions[i].replace(/^\d+/, pos));
    }
    list.params = list.params.map(p => p.startsWith("item_id:") ? "item_id:"+found.join(".") : p);
    saveHomeLists();
    return true;
}

async function fetchHomeList(view, id, count) {
    let list = homeLists[id];
    let fetchList = async () => {
        let {data} = await lmsCommand(view.playerId(), list.command.concat([0, count], list.params), undefined, HOME_LIST_TIMEOUT);
        return data ? data.result : undefined;
    };
    let result = await fetchList();
    if (undefined==list.path || sameHomeListResult(result, homeListResults[id])) {
        return result; // With the same contents it is the same list, so no need to look at the menu
    }
    if (!arraysEqual(await homeListPath(view, list), list.path)) {
        return await findHomeList(view, list) ? fetchList() : undefined;
    }
    return result;
}

// Each row that is added to the home screen moves what is below. So don't draw each on its own, but wait for the others
// until drawHomeNow is called, or HOME_DRAW_DELAY has passed since the first.
function drawHomeSoon(draw) {
    homeDraw.draw = draw;
    if (undefined==homeDraw.timer) {
        homeDraw.timer = setTimeout(drawHomeNow, HOME_DRAW_DELAY);
    }
}

function drawHomeNow() {
    let draw = homeDraw.draw;
    clearTimeout(homeDraw.timer);
    homeDraw = {timer:undefined, draw:undefined};
    if (undefined!=draw) {
        draw();
    }
}

// Get the contents of the shown lists, and call 'changed' whenever one is different. What is on screen comes first, the
// others follow with less requests at once. Browsers only send a few to a server at a time, and there have to be some
// left for whatever the user does next. After that 'isWanted' is false, and the remaining lists wait for the next visit.
// Calls 'complete' once all that is on screen is there, and at the end.
function refreshHomeLists(view, ids, count, isWanted, changed, complete) {
    let waiting = ids.slice();
    let active = new Set();
    let startNext = () => {
        while (waiting.length>0 && isWanted()) {
            let onScreen = homeRowsOnScreen(view);
            let next = waiting.findIndex(id => onScreen.has(id));
            if (active.size>=(next<0 ? MAX_HIDDEN_HOME_LIST_REQUESTS : MAX_HOME_LIST_REQUESTS)) {
                return;
            }
            let id = waiting.splice(Math.max(next, 0), 1)[0];
            active.add(id);
            refreshHomeList(view, id, count).then(isDifferent => {
                let onScreen = homeRowsOnScreen(view);
                active.delete(id);
                if (isWanted()) {
                    if (isDifferent) {
                        changed();
                    }
                    let missing = [...active].concat(waiting);
                    if (missing.length<1 || (onScreen.has(id) && !missing.some(m => onScreen.has(m)))) {
                        complete();
                    }
                }
                startNext();
            });
        }
    };
    startNext();
}

async function refreshHomeList(view, id, count) {
    try {
        let before = homeListResults[id];
        homeListResults[id] = await fetchHomeList(view, id, count);
        return !sameHomeListResult(homeListResults[id], before);
    } catch (err) {
        logError(err); // Keep what we have, could be a temporary problem
        return false;
    }
}

// LMS sends the keys of an object in a different order each time.
function sameHomeListResult(a, b) {
    let sortKeys = (key, val) => val && "object"==typeof val && !Array.isArray(val) ? Object.keys(val).sort().map(k => [k, val[k]]) : val;
    return JSON.stringify(a, sortKeys)==JSON.stringify(b, sortKeys);
}

// Whether there is nothing to wait for before the home screen is drawn.
function haveHomeListsOnScreen(view) {
    return [...homeRowsOnScreen(view)].every(id => undefined==homeLists[id] || undefined!=homeListResults[id]);
}

// IDs of the rows that are in the visible part of the home screen, or will be once they have contents.
function homeRowsOnScreen(view) {
    if (!view.isTop || !view.scrollElement) {
        return new Set();
    }
    let heights = {};
    let id = undefined;
    for (let i=0, loop=view.grid.rows, len=loop.length; i<len; ++i) {
        id = loop[i].header && loop[i].item ? loop[i].item.id : id;
        heights[id] = (heights[id] || 0) + loop[i].size;
    }
    let isDrawn = Object.keys(heights).length>0;
    let bottom = 0;
    return new Set(view.$store.state.detailedHomeItems.filter(id => {
        let top = bottom;
        let isEmpty = isDrawn && (undefined==homeLists[id] || (undefined!=homeListResults[id] && !(homeListResults[id].count>0)));
        bottom += heights[id] || (isEmpty ? 0 : HOME_ROW_HEIGHT);
        return bottom>view.scrollElement.scrollTop && top<view.scrollElement.scrollTop+view.scrollElement.clientHeight;
    }));
}

// Copy of the response for the home screen's other rows, with the lists added as if they were part of it.
function addHomeListResults(data, ids) {
    let copy = JSON.parse(JSON.stringify(data));
    for (let i=0, len=ids.length; i<len; ++i) {
        let result = homeListResults[ids[i]];
        if (undefined==result || !homeLists[ids[i]]) {
            continue;
        }
        result = JSON.parse(JSON.stringify(result));
        let name = "material_home_"+ids[i].substring(HOME_LIST_PREFIX.length);
        let loop = HOME_LIST_LOOPS.find(l => undefined!=result[l+"_loop"]);
        if (undefined!=result.item_loop) {
            copy.result[name+"_obj"] = result;
        } else if (undefined!=loop) {
            homeLists[ids[i]].loop = loop;
            copy.result[name+"_loop"] = result[loop+"_loop"];
            copy.result[name+"_loop_len"] = result.count;
        }
    }
    return copy;
}

// Entries for the code that handles rows of any kind.
function homeListRows() {
    return Object.keys(homeLists).map(id => {
        let list = homeLists[id];
        return {id:id, title:list.title, icon:list.icon, svg:list.svg, image:list.image, command:list.command, params:list.params, loop:list.loop, path:list.path, from:list.from, isHomeList:true};
    });
}

// All rows there can be on the home screen: built-in ones, those registered by plugins, and the lists added by the user.
function allHomeRows() {
    let std = stdHomeRows();
    return Object.keys(std).map(id => Object.assign({id:id}, std[id])).sort(titleSort)
        .concat(lmsOptions.home3rdPartyExtraLists.map(r => { let row = Object.assign({}, r); mapIcon(row); return row; })
            .sort((a, b) => (a.app||"")==(b.app||"") ? titleSort(a, b) : (a.app||"")<(b.app||"") ? -1 : 1))
        .concat(homeListRows());
}

// Where the contents of a row are from
function homeRowOrigin(row, appNames) {
    if (row.isHomeList) {
        let app = appNames[row.command[0]];
        let titles = undefined!=row.path && undefined!=app ? [app].concat(row.path) : row.from;
        return undefined==titles ? i18n("My Music") : titles.join(" \u203a ");
    }
    if (!row.id.startsWith(DETAILED_HOME_STD_PREFIX) && DETAILED_HOME_EXPLORE!=row.id) {
        return [appNames[row.app], row.subtitle].filter(t => undefined!=t && ""!=t).join(SEPARATOR);
    }
    if (DETAILED_HOME_EXPLORE==row.id || DETAILED_HOME_STD_PREFIX+"favorites"==row.id || DETAILED_HOME_STD_PREFIX+"radios"==row.id) {
        return row.subtitle;
    }
    return [i18n("My Music"), row.subtitle].filter(t => undefined!=t).join(SEPARATOR);
}

// Built-in rows this server supports.
function stdHomeRows() {
    let rows = {};
    rows[DETAILED_HOME_STD_PREFIX+"new"] = {title:i18n('New Music'), icon:"new_releases"};
    rows[DETAILED_HOME_STD_PREFIX+"favorites"] = {title:i18n('Favorites'), icon:"favorite"};
    if (LMS_VERSION>=90100 && LMS_STATS_ENABLED) {
        rows[DETAILED_HOME_STD_PREFIX+"recentlyplayed"] = {title:i18n('Recently Played'), icon:"history"};
        rows[DETAILED_HOME_STD_PREFIX+"playcount"] = { title:i18n('Most Played'), subtitle:i18n('Based upon total play count.'), svg:"staralbum"};
        rows[DETAILED_HOME_STD_PREFIX+"popular"] = { title:lmsOptions.supportReleaseTypes ? i18n('Popular Releases') : i18n('Popular Albums'), subtitle:i18n('Based upon play count for the past few months only.'), svg:"popularalbum"};
        rows[DETAILED_HOME_STD_PREFIX+"artists_new"] = { title:i18n('New Artists'), svg:"artistnew"};
        rows[DETAILED_HOME_STD_PREFIX+"artists_recentlyplayed"] = { title:i18n('Recently Played Artists'), svg:"artistrecent"};
        rows[DETAILED_HOME_STD_PREFIX+"artists_playcount"] = { title:i18n('Most Played Artists'), subtitle:i18n('Based upon total play count.'), svg:"artiststar"};
        rows[DETAILED_HOME_STD_PREFIX+"artists_popular"] = { title:i18n('Popular Artists'), subtitle:i18n('Based upon play count for the past few months only.'), svg:"artistpopular"};
    }
    rows[DETAILED_HOME_STD_PREFIX+"random"] = { title:lmsOptions.supportReleaseTypes ? i18n("Random Releases") : i18n("Random Albums"), svg:"dice-album"};
    rows[DETAILED_HOME_STD_PREFIX+"radios"] = { title:i18n('Radios'), subtitle:i18n("List radio stations from favorites."), svg:"radio"}
    if (lmsOptions.playlistImages) {
        rows[DETAILED_HOME_STD_PREFIX+"playlists"] = { title:i18n('Playlists'), icon:"list"};
    }
    if (LMS_VERSION>=90000) {
        rows[DETAILED_HOME_STD_PREFIX+"changed"] = { title:lmsOptions.supportReleaseTypes ? i18n("Recently Updated Releases") : i18n("Recently Updated Albums"), svg:"updated-music"};
    }
    rows[DETAILED_HOME_EXPLORE] = {title:i18n("Explore"), subtitle:[i18n("My Music"), i18n("Radio"), i18n("Favorites"), i18n("Apps")].join(", "), icon:"music_note"};
    return rows;
}
