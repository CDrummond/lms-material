/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */

const ROLES_PLACEHOLDER = 200000000;
const SERVICES_PLACEHOLDER = 300000000;
// Control which apps can have add/play/append entries in toolbar
const ALLOW_ADD_ALL = new Set(['trackinfo', 'youtube', 'youtubemusic', 'spotty', 'spoton', 'qobuz', 'tidal', 'wimp' /*is Tidal*/, 'deezer', 'tracks', 'bandcamp']); // Allow add-all/play-all from 'trackinfo', as Spotty's 'Top Titles' access via 'More' needs this

function browseCanSelect(item) {
    return undefined!=item && (undefined!=item.stdItem || (item.menu && item.menu.length>0));
}

function browseLibId(view) {
    return view.currentLibId ? view.currentLibId : view.$store.state.library ? view.$store.state.library : LMS_DEFAULT_LIBRARY;
}

function browseCanUseCache(view) {
    return LMS_DEFAULT_LIBRARIES.has(""+browseLibId(view));
}

function browseAddLibId(view, params) {
    let libId = browseLibId(view);
    if (libId) {
        params.push("library_id:"+libId);
    }
}

function browseMatches(text, title) {
    if (title.startsWith(text)) {
        return true;
    }
    let pos = title.indexOf(' ');
    if (pos>0) {
        let afterFirst=title.substring(pos+1);
        if (afterFirst.startsWith(text)) {
            return true;
        }
    }
    return false;
}

// lmsLastKeyPress is defined in server.js
function browseHandleKey(view, event) {
    if (event.target.tagName.toLowerCase() !== 'input' && !event.ctrlKey && !event.altKey && !event.metaKey && undefined!=view.jumplist && view.jumplist.length>1 &&
        view.$store.state.openDialogs.length<1 && view.$store.state.visibleMenus.size<1 && (view.$store.state.desktopLayout || view.$store.state.page=="browse")) {
        let key = event.key.toUpperCase();
        if ('#'==key) {
            lmsLastKeyPress = undefined;
            view.jumpTo(view.jumplist[0].index);
        } else {
            let now = new Date().getTime();
            if (undefined==lmsLastKeyPress || (now-lmsLastKeyPress.time)>1000) {
                lmsLastKeyPress = undefined;
                for (let i=0, loop=view.jumplist, len=loop.length; i<len; ++i) {
                    if (loop[i].key == key) {
                        view.jumpTo(loop[i].index);
                        lmsLastKeyPress = {key:key, text:''+key, time:now, invalid:false};
                        break;
                    }
                }
            } else { // Next key in sequence?
                lmsLastKeyPress.time = now;
                if (!lmsLastKeyPress.invalid) {
                    for (let i=0, loop=view.jumplist, len=loop.length; i<len; ++i) {
                        if (loop[i].key == lmsLastKeyPress.key) {
                            let isEnter = 'ENTER'==key;
                            if (!isEnter) {
                                lmsLastKeyPress.text+=key;
                            }
                            for (let j=loop[i].index, jloop=view.items, jlen=jloop.length; j<jlen && jloop[j].textkey==lmsLastKeyPress.key; ++j) {
                                let title = jloop[j].title.toUpperCase();
                                if (browseMatches(lmsLastKeyPress.text, title) || browseMatches(lmsLastKeyPress.text, title.replaceAll('.', '').replaceAll('(', '').replaceAll(')', '').replaceAll('/', '').replaceAll('-', '').replaceAll(',', ''))) {
                                    if (isEnter) {
                                        browseClick(view, view.items[j], j);
                                    } else {
                                        view.jumpTo(j);
                                        return;
                                    }
                                }
                            }
                            break;
                        }
                    }
                    lmsLastKeyPress.invalid = true;
                }
            }
        }
    }
}

function browseAddHistory(view) {
    addBrowserHistoryItem();
    view.history.push(browseSnapshot(view));
    view.prevPage = undefined;
}

// All that is needed to show the current list again
function browseSnapshot(view) {
    var prev = {};
    prev.items = view.items;
    prev.listSize = view.listSize;
    prev.allTracksItem = view.allTracksItem;
    prev.jumplist = view.jumplist;
    prev.numHeaders = view.numHeaders;
    prev.baseActions = view.baseActions;
    prev.current = view.current;
    prev.currentLibId = view.currentLibId;
    prev.pinnedItemLibName = view.pinnedItemLibName;
    prev.currentBaseActions = view.currentBaseActions;
    prev.currentItemImage = view.currentItemImage;
    prev.currentActions = view.currentActions;
    prev.headerTitle = view.headerTitle;
    prev.headerSubTitle = view.headerSubTitle;
    prev.historyExtra = view.historyExtra;
    prev.detailedSubInfo = view.detailedSubInfo;
    prev.detailedSubExtra = view.detailedSubExtra;
    prev.extraInfo = view.extraInfo;
    prev.tbarActions = view.tbarActions;
    prev.pos = view.scrollElement.scrollTop;
    prev.grid = view.grid;
    prev.hoverBtns = view.hoverBtns;
    prev.command = view.command;
    prev.subtitleClickable = view.subtitleClickable;
    prev.prevPage = view.prevPage;
    prev.allItems = view.allItems;
    prev.inGenre = view.inGenre;
    prev.searchActive = view.searchActive;
    prev.canDrop = view.canDrop;
    prev.itemCustomActions = view.itemCustomActions;
    return prev;
}

function browseActions(view, item, args, count, showWorks, addRoleAndServices, isVariousArtists) {
    var actions=[];
    if ((undefined==item || undefined==item.id || !item.id.startsWith(MUSIC_ID_PREFIX)) && // Exclude 'Compilations'
        (undefined==args['artist'] || !isVariousArtists)) {
        if (LMS_P_MAI) {
            if (undefined!=args['album_id'] || (undefined!=args['album'] && (undefined!=args['artist_id'] || undefined!=args['artist']))) {
                actions.push({title:i18n('Information'), icon:'album', stdItem:STD_ITEM_MAI,
                              do:{ command: undefined!=args['album_id']
                                                ? ['musicartistinfo', 'albumreview', 'html:1', 'album_id:'+args['album_id']]
                                                : undefined!=args['artist_id']
                                                    ? ['musicartistinfo', 'albumreview', 'html:1', 'album:'+args['album'], 'artist_id:'+args['artist_id']]
                                                    : ['musicartistinfo', 'albumreview', 'html:1', 'album:'+args['album'], 'artist:'+args['artist']],
                                   params:[]},
                              weight:100});
            } else if (undefined!=args['work_id']) {
                actions.push({title:i18n('Information'), svg:'classical-work', stdItem:STD_ITEM_MAI,
                              do:{ command: ['musicartistinfo', 'workreview', 'html:1', 'work_id:'+args['work_id']], params:[]},
                              weight:100});
            } else if (undefined!=args['artist_id'] || undefined!=args['artist']) {
                actions.push({title:i18n('Information'), svg:'artist', stdItem:STD_ITEM_MAI,
                              do:{ command: undefined!=args['artist_id']
                                                ? ['musicartistinfo', 'biography', 'html:1', 'artist_id:'+args['artist_id']]
                                                : ['musicartistinfo', 'biography', 'html:1', 'artist:'+args['artist']],
                                   params:[]},
                              weight:100});
                actions.push({title:i18n('Pictures'), icon:'insert_photo',
                              do:{ command: undefined!=args['artist_id']
                                                ? ['musicartistinfo', 'artistphotos', 'html:1', 'artist_id:'+args['artist_id']]
                                                : ['musicartistinfo', 'artistphotos', 'html:1', 'artist:'+args['artist']],
                                   params:[]},
                              weight:101});
            }
            if (undefined!=args['path'] && args['path'].length>0 && !queryParams.party && !LMS_KIOSK_MODE) {
                actions.push({localfiles:true, title:i18n('Local files'), icon:'insert_drive_file', do:{ command:['musicartistinfo', 'localfiles', 'folder:'+args['path']], params:[]}, weight:102});
            }
        }
        if ((LMS_P_AM!=undefined || LMS_P_BMIX || LMS_P_LMIX) && !queryParams.party && undefined!=args['artist']) {
            actions.push({title:i18n('Start artist mix'), svg:'music-mix', stdItem:STD_ITEM_MIX,
                           command:["playlist", "play",
                                     LMS_P_AM!=undefined
                                        ? (LMS_P_AM=='m' ? "audiomusemixer" : "audiomuse") + "://?count=10&dstm=1" + (undefined!=args['artist_id'] ? "&artist_id="+args['artist_id'] : "") + "&artist="+encodeURIComponent(args['artist'])
                                   : LMS_P_BMIX
                                        ? "blissmixer://?count=10&dstm=1&artist="+encodeURIComponent(args['artist'])
                                        : "lastmix://play?artist="+encodeURIComponent(args['artist'])
                                   ], weight:103});
        }

        if (undefined!=args['artist_id'] && undefined==args['album_id'] && undefined!=args['count'] && args['count']>1) {
            var params = [SORT_KEY+TRACK_SORT_PLACEHOLDER, PLAYLIST_TRACK_TAGS, 'artist_id:'+args['artist_id']];
            if (undefined!=args['role_id']) {
                params.push(args['role_id']);
            }
            if (undefined!=args['genre_id']) {
                params.push(args['genre_id']);
            }
            browseAddLibId(view, params);
            actions.push({title:ACTIONS[ALL_TRACKS_ACTION].title, icon:ACTIONS[ALL_TRACKS_ACTION].icon, do:{ command: ['tracks'], params: params}, weight:80, stdItem:STD_ITEM_ALL_TRACKS});
            if (lmsOptions.supportReleaseTypes && args['multi-group']) {
                actions.push({action:ALL_RELEASES_ACTION, weight:81});
            }
        } else if (undefined!=args['work_id'] && undefined!=args['composer_id'] && undefined!=args['count'] && args['count']>1) {
            var params = [SORT_KEY+TRACK_SORT_PLACEHOLDER, PLAYLIST_TRACK_TAGS, 'work_id:'+args['work_id'], args['composer_id'], undefined!=args['performance'] ? args['performance'] : 'performance:-1'];
            if (item && item.album_id) {
                params.push('album_id:'+item.album_id);
            }
            browseAddLibId(view, params);
            actions.push({title:ACTIONS[ALL_TRACKS_ACTION].title, icon:ACTIONS[ALL_TRACKS_ACTION].icon, do:{ command: ['tracks'], params: params}, weight:80, stdItem:STD_ITEM_ALL_TRACKS});
        }

        if (undefined!=args['artist_id'] && addRoleAndServices) {
            actions.push({title:"", weight:81, id:ROLES_PLACEHOLDER});
        }
        if ((undefined!=args['artist_id'] || undefined!=args['artist']) && addRoleAndServices && (LMS_P_YT || view.onlineServices.length>0)) {
            actions.push({title:"", weight:82, id:SERVICES_PLACEHOLDER});
        }
        if (showWorks) {
            let command = {command: ['works'], params:[view.current.id]};
            addParentParams(view.command, command, false);
            actions.push({title:i18n('Works'), subtitle:args['artist'], svg:'classical-work', stdItem:STD_ITEM_CLASSICAL_WORKS, do:command, weight:83});
        }
    }

    if (undefined!=item && undefined!=item.stdItem && item.stdItem < STD_ITEMS.length && undefined!=STD_ITEMS[item.stdItem].actionMenu) {
        var weight = 200;
        for (var i=0, loop=STD_ITEMS[item.stdItem].actionMenu, len=loop.length; i<len; ++i) {
            if (CUSTOM_ACTIONS==loop[i]) {
                let itemCustomActions = view.itemCustomActions;
                if (undefined==itemCustomActions || !(itemCustomActions instanceof Array) || itemCustomActions.length<1) {
                    itemCustomActions = getCustomActions(STD_ITEM_ARTIST==item.stdItem || STD_ITEM_WORK_COMPOSER==item.stdItem
                                                 ? "artist"
                                              : STD_ITEM_ALBUM==item.stdItem
                                                 ? "album"
                                              : STD_ITEM_PLAYLIST==item.stdItem
                                                 ? "playlist"
                                              : undefined);
                }
                if (undefined!=itemCustomActions) {
                    for (var c=0, clen=itemCustomActions.length; c<clen; ++c) {
                        weight++;
                        itemCustomActions[c].weight=weight;
                        itemCustomActions[c].custom=true;
                        actions.push(itemCustomActions[c]);
                    }
                }
            } else if (ADD_RANDOM_ALBUM_ACTION!=loop[i] || count>1) {
                weight++;
                actions.push({action:loop[i], weight:ALBUM_SORTS_ACTION==loop[i] || TRACK_SORTS_ACTION==loop[i]
                                                ? 10
                                                : SCROLL_TO_ACTION==loop[i]
                                                    ? 15
                                                    : INSERT_ACTION==loop[i]
                                                        ? 20
                                                        : PLAY_SHUFFLE_ACTION==loop[i]
                                                            ? 25
                                                            : ADD_RANDOM_ALBUM_ACTION==loop[i]
                                                                ? 30
                                                                : MORE_LIB_ACTION==loop[i]
                                                                    ? 1000
                                                                    : weight});
            }
        }
    }

    return actions;
}

function browseHandleNextWindow(view, item, command, resp, isMoreMenu, isBrowse) {
    // If called with isBrowse==true, then previous list will have been added to history, so if
    // we go-back we are going back to that.
    var nextWindow = item.nextWindow
                        ? item.nextWindow
                        : item.actions && item.actions.go && item.actions.go.nextWindow
                            ? item.actions.go.nextWindow
                            : undefined;
    if (nextWindow) {
        nextWindow=nextWindow.toLowerCase();
        var message = resp.items && 1==resp.items.length && "text"==resp.items[0].type && resp.items[0].title && !msgIsEmpty(resp.items[0].title)
                        ? resp.items[0].title : item.title;
        bus.$emit('showMessage', message);
        if (nextWindow=="refresh" || (isMoreMenu && nextWindow=="parent")) {
            if (isBrowse) {
                browseGoBack(view, true);
            } else {
                view.refreshList();
            }
        } else if (view.history.length>0 && (nextWindow=="parent" || /*nextWindow=="nowplaying" ||*/ (isMoreMenu && nextWindow=="grandparent"))) {
            // If "trackinfo items" has "parent" and returns an empty list, then don't go back... Work-around for:
            // https://forums.lyrion.org/showthread.php?109624-Announce-Material-Skin&p=983626&viewfull=1#post983626
            if (nextWindow!="parent" || command.command[0]!="trackinfo" || command.command[1]!="items" || !resp.items || resp.items.length>0) {
                if (isBrowse) {
                    view.history.pop();
                }
                browseGoBack(view, true);
            }
        } else if (nextWindow=="grandparent" && view.history.length>1) {
            if (isBrowse) {
                view.history.pop();
            }
            view.history.pop();
            browseGoBack(view, true);
        }
        if (nextWindow=="nowplaying") {
            if (!view.$store.state.desktopLayout) {
                view.$store.commit('setPage', 'now-playing');
            }
            browseGoBack(view, true);
        } else if (nextWindow=="home") {
            browseGoHome(view);
        }
        return true;
    }
    return false;
}

function browseHasCurrentAction(view, action) {
    return view.currentActions.some(a => a.action==action);
}

// If a 'current' action is invoked then the item's id is 'currentaction:' but we ideally
// want the item the action was invoked on. Hence we iterate back in the history looking
// for non 'currentaction:' id...
function browseGetCurrent(view) {
    if (view.current.id.startsWith("currentaction:")) {
        for (let i=view.history.length-1; i>=0; --i) {
            if (undefined==view.history[i].current) {
                break;
            }
            if (!view.history[i].current.id.startsWith("currentaction:")) {
                return view.history[i].current;
            }
        }
    }
    return view.current;
}

function browseHandleListResponse(view, item, command, resp, prevPage, appendItems) {
    if (resp && resp.items) {
        if (appendItems) {
            view.items.push.apply(view.items, resp.items);
            try {
                let existingJump = new Set();
                if (view.jumplist) {
                    for (let j=0, list=view.jumplist, len=list.length; j<len; ++j) {
                        existingJump.add(list[j].key);
                    }
                    for (let j=0, list=resp.jumplist, len=list.length; j<len; ++j) {
                        if (!existingJump.has(list[j].key)) {
                            existingJump.add(list[j].key);
                            view.jumplist.append(list[j]);
                        }
                    }
                } else{
                    view.jumplist = resp.jumplist;
                }
            } catch(e) { }
            if (resp.subtitle) {
                view.headerSubTitle=resp.subtitle;
            } else if (view.listSize!=resp.listSize) {
                view.headerSubTitle=0==view.listSize ? i18n("Empty") : i18np("1 Item", "%1 Items", view.listSize);
            }
            view.listSize=resp.listSize;
            view.numHeaders += resp.numHeaders;
            view.$nextTick(function () {
                view.filterJumplist();
                view.layoutGrid(true);
                setScrollTop(view, view.scrollElement.scrollTop);
            });
            return;
        }
        if (0==resp.items.length && command.command.length>1 && "podcasts"==command.command[0] && ("addshow"==command.command[1] || "delshow"==command.command[1])) {
            bus.$emit('showMessage', item.title);
            view.history[view.history.length-2].needsRefresh = true;
            view.fetchingItem = undefined;
            browseGoBack(view, );
            return;
        }
        forgetForwardLists(window.mskHistoryPos+1);
        // Only add history if view is not a search response replacing a search response...
        if ((SEARCH_ID!=item.id && ADV_SEARCH_ID!=item.id) || undefined==view.current || (SEARCH_ID!=view.current.id && ADV_SEARCH_ID!=view.current.id)) {
            let addToHistory = true;
            if (command.ismore) {
                // If this command is a "More..." listing then remove any current "More..."
                // from the history, and don't ad dto history.
                // Basically dont want "My Music / Album / More / Track Info / More / More / etc...
                if (addToHistory && view.command && view.command.ismore) {
                    // Curent view is "More..." so dont add that to history
                    addToHistory = false;
                } else {
                    for (let i=0, len=view.history.length; i<len; ++i) {
                        if (view.history[i].command && view.history[i].command.ismore) {
                            // Found "More..." in history stack, so remove
                            view.history.splice(i, len-i);
                            addToHistory = false;
                            break;
                        }
                    }
                }
            } else if (view.current && view.current.id.startsWith(SEARCH_ID_PREFIX) ) {
                // Try to ensure there is only one "Search - XXX" entry in history.
                for (let i=0, len=view.history.length; i<len; ++i) {
                    if (view.history[i].current && view.history[i].current.id.startsWith(SEARCH_ID_PREFIX)) {
                        // Found "Search..." in history stack, so remove
                        view.history.splice(i, len-i);
                        break;
                    }
                }
            }
            if (addToHistory) {
                browseAddHistory(view);
            }
        }
        view.canDrop = resp.canDrop;
        view.searchActive = item.id.startsWith(SEARCH_ID) ? 1 : 0;
        view.command = command;
        view.command.itemId = item.id; // Some views don't set the command, so it can be that of an earlier one
        view.numHeaders = resp.numHeaders;
        view.currentBaseActions = view.baseActions;
        view.currentItemImage = resp.image;
        let wasSearch = (item.type=="search" || item.type=="entry") && undefined!=view.enteredTerm;
        // If this is an (e.g.) Spotty search then parent list (with search entry) will need refreshing
        if (wasSearch && command.command.length>1 && "items"==command.command[1]) {
            view.history[view.history.length-1].needsRefresh = true;
        }
        view.headerTitle=item.title
                            ? wasSearch
                                ? stripLinkTags(item.title)+SEPARATOR+view.enteredTerm
                                : stripLinkTags(item.title)+(undefined==resp.titleSuffix ? "" : resp.titleSuffix)
                            : "?";
        view.items=resp.items;
        if (undefined!=view.extra) {
            if (view.extra.id==view.current.id && undefined!=view.extra.html) {
                browseAddExtra(view, view.extra.html);
            }
            view.extra = undefined;
        }
        //var libname = view.current ? view.current.libname : undefined;
        view.current = item;
        view.currentLibId = command.libraryId;
        view.pinnedItemLibName = item.libname ? item.libname : view.pinnedItemLibName;
        view.listSize=resp.listSize ? resp.listSize : 0;
        view.allTracksItem=resp.allTracksItem;
        view.jumplist=resp.jumplist;
        view.filteredJumplist = [];
        view.baseActions=resp.baseActions;
        view.tbarActions=[];
        view.isTop = false;
        view.subtitleClickable = (!IS_MOBILE || lmsOptions.touchLinks) &&
            ( (view.items.length>0 && undefined!=view.items[0].id && undefined!=view.items[0].artist_id && view.items[0].id.startsWith("album_id:")) ||
              (view.items.length>1 && view.items[0].header && undefined!=view.items[1].id && undefined!=view.items[1].artist_id && view.items[1].id.startsWith("album_id:")));
        view.grid = {allowed:resp.canUseGrid ? true : false,
                     use: resp.forceGrid || (view.$store.state.gridPerView ? isSetToUseGrid(gridCommand(view), view.current) : view.grid.use),
                     numColumns:0, ih:GRID_MIN_HEIGHT, rows:[], few:false, haveSubtitle:true, multiSize:false, type:resp.gridType};
        view.jumplistActive=0;
        view.prevPage = prevPage;
        view.hoverBtns = !IS_MOBILE && view.items.length>0 &&
                         ( (undefined!=view.items[0].stdItem && view.items[0].stdItem!=STD_ITEM_GENRE && view.items[0].stdItem!=STD_ITEM_WORK_GENRE && view.items[0].stdItem!=STD_ITEM_YEAR) ||
                           (view.items.length>1 && view.items[0].header && undefined!=view.items[1].stdItem && view.items[1].stdItem!=STD_ITEM_GENRE && view.items[1].stdItem!=STD_ITEM_YEAR) ||
                           resp.allowHoverBtns );

        // Get list of actions (e.g. biography, online services) to show in subtoolbar
        view.currentActions=[];
        let curitem = browseGetCurrent(view);
        let listingArtistAlbums = !curitem.isVa && curitem.id.startsWith("artist_id:");
        let listingAlbumTracks = curitem.id.startsWith("album_id:");
        let listingWorkAlbums = curitem.id.startsWith("work_id:");
        let listingAlbums = view.command.command[0]=="albums";
        let listingWorks = view.command.command[0]=="works";
        let listingTracks = view.command.command[0]=="tracks";
        let title = curitem.noReleaseGrouping ? curitem.title.split(SEPARATOR)[0] : curitem.title;
        let artist_id = listingArtistAlbums ? curitem.id.split(":")[1] : undefined;
        let album_id = listingAlbumTracks ? originalId(curitem.id).split(":")[1] : undefined;
        let work_id = listingWorkAlbums ? curitem.id.split(":")[1] : undefined;
        let addWorksRolesServices = listingArtistAlbums && listingAlbums && LMS_VERSION>=90000 && view.items.length>0;
        if (!curitem.id.startsWith(MUSIC_ID_PREFIX)) {
            if (!listingArtistAlbums && listingAlbums && !curitem.isVa) {
                let pos = getField(command, "artist_id");
                if (pos>=0) {
                    listingArtistAlbums = true;
                    let parts = title.split(":");
                    parts.shift();
                    title=parts.join(" ");
                    artist_id = command.params[pos].split(":")[1];
                }
            } else if (!listingAlbumTracks && listingTracks) {
                let pos = getField(command, "album_id");
                if (pos>=0) {
                    listingAlbumTracks = true;
                    let parts = title.split(":");
                    parts.shift();
                    title=parts.join(" ");
                    album_id = originalId(command.params[pos]).split(":")[1];
                    pos = getField(command, "artist_id");
                    if (pos>=0) {
                        artist_id = command.params[pos].split(":")[1];
                    }
                }
            }
        }
        var canAddAlbumSort=true;
        if (((listingArtistAlbums || listingWorkAlbums) && (listingAlbums || listingWorks)) || (listingAlbumTracks && listingTracks)) {
            var actParams = new Map();
            var showWorksInMenu = false;
            var currentId = curitem.id.split(':');
            var isVariousArtists = false;
            if (currentId[1].indexOf(".")<0) {
                actParams[currentId[0]]=currentId[1];
            }
            if (undefined!=artist_id && artist_id.indexOf(".")<0) {
                actParams["artist_id"] = originalId(artist_id);
            }
            if (undefined!=work_id && work_id.indexOf(".")<0) {
                actParams["work_id"] = originalId(work_id);
            }
            if (undefined!=album_id && album_id.indexOf(".")<0) {
                actParams["album_id"] = originalId(album_id);
            }
            if (listingArtistAlbums) {
                actParams['artist']=title;
                actParams['count']=resp.items.length;
                var field = getField(view.command, "role_id:");
                if (field>=0) {
                    actParams['role_id']=view.command.params[field];
                }
                field = getField(view.command, "genre_id:");
                if (field>=0) {
                    actParams['genre_id']=view.command.params[field];
                }
                if (resp.items.length>1 && resp.items[0].header) {
                    actParams['multi-group'] = true;
                }
                isVariousArtists = title==i18n('Various Artists') || title==lmsOptions.variousArtistsString || title.toLowerCase()=='various artists';
                if (isVariousArtists) {
                    addWorksRolesServices = false;
                } else {
                    showWorksInMenu = LMS_VERSION>=90000 && (!lmsOptions.listWorks || !lmsOptions.showArtistWorks) && getField(view.command, "work_id:")<0;
                }
            } else if (listingWorkAlbums) {
                actParams['composer']=title;
                actParams['count']=resp.items.length;
                var field = getField(view.command, "composer_id:");
                if (field>=0) {
                    actParams['composer_id']=originalId(view.command.params[field]);
                }
                field = getField(view.command, "performance:");
                if (field>=0) {
                    actParams['performance']=view.command.params[field];
                }
            } else {
                actParams['album']=title;
                if (view.items.length>0) {
                    let url = view.items[0].header ? (view.items.length>1 ? view.items[1].url : undefined) : view.items[0].url;
                    if (undefined!=url && /^file:\/\//.test(url)) {
                        let path = localPath(url);
                        if (undefined!=path) {
                            actParams['path'] = path;
                        }
                    }
                }
            }

            view.currentActions = browseActions(view, resp.items.length>0 ? item : undefined, actParams, resp.items.length, showWorksInMenu, addWorksRolesServices, isVariousArtists);
            if (listingArtistAlbums) {
                if (showWorksInMenu) {
                    let command = {command:['works'], params:[curitem.id]};
                    addParentParams(view.command, command, false);
                    lmsList('', command.command, command.params, 0, 1, false, view.nextReqId()).then(({data}) => {
                        logJsonMessage("RESP", data);
                        if (!data || !data.result || !data.result.works_loop || data.result.works_loop.length<1) {
                            for (var i=0, loop=view.currentActions, len=loop.length; i<len; ++i) {
                                if (loop[i].stdItem==STD_ITEM_CLASSICAL_WORKS) {
                                    loop.splice(i, 1);
                                    break;
                                }
                            }
                        }
                    }).catch(err => {
                    });
                }
            } else if (!listingWorkAlbums && undefined!=LMS_P_RP && view.$store.state.showRating && view.items.length>1 && !queryParams.party && !LMS_KIOSK_MODE) {
                view.currentActions.push({albumRating:true, title:i18n("Set rating for all tracks"), icon:"stars", weight:102});
            }
            if (LMS_P_MAI && undefined!=actParams['path'] && actParams['path'].length>0 && !queryParams.party && !LMS_KIOSK_MODE) {
                // Check we have some local files, if not hide entry!
                lmsCommand('', ['musicartistinfo', 'localfiles', 'folder:'+actParams['path']]).then(({data}) => {
                    logJsonMessage("RESP", data);
                    if (!data || !data.result || !data.result.item_loop || data.result.item_loop.length<1) {
                        for (var i=0, loop=view.currentActions, len=loop.length; i<len; ++i) {
                            if (loop[i].localfiles) {
                                loop.splice(i, 1);
                                break;
                            }
                        }
                    }
                }).catch(err => {
                });
            }
            // Artist from online service, but no albums? Add links to services...
            if (listingArtistAlbums && view.items.length==0 && view.onlineServices.length>0) {
                view.items.push({id:"intro", title:i18n("No albums have been favorited for this artist. Please use the entries below to look for albums on your online services."), type:"text"});
                canAddAlbumSort = false;
                for (var i=0, loop=view.onlineServices, len=loop.length; i<len; ++i) {
                    var emblem = getEmblem(loop[i].toLowerCase()+':');
                    view.items.push({title:/*!i81n*/'wimp'==loop[i] ? 'Tidal' : capitalize(loop[i]),
                                     svg:emblem ? emblem.name : undefined, id:loop[i], artist_id:artist_id, currentAction:true});
                }
            }
        } else if (undefined!=resp.actionItems && resp.actionItems.length>0) {
            view.currentActions = resp.actionItems;
        }
        if (listingArtistAlbums) {
            let index = getField(command, "genre_id:");
            // Get genres for artist...
            let genreReqArtist = curitem.id;
            if (!genreReqArtist.startsWith("artist_id:") && view.history.length>1) {
                genreReqArtist = view.history[view.history.length-1].current.id;
            }
            if (genreReqArtist.startsWith("artist_id:")) {
                let params = [genreReqArtist].concat(index<0 ? [] : [command.params[index]]);
                browseAddLibId(view, params);
                lmsList('', ['genres'], params, 0, 25, false, view.nextReqId()).then(({data}) => {
                    let currentId = curitem.id;
                    if (!currentId.startsWith("artist_id:") && view.history.length>1) {
                        currentId = view.history[view.history.length-1].current.id;
                    }
                    if (data.result && data.result.genres_loop && genreReqArtist==currentId) {
                        let genreList = [];
                        let genreListPlain = [];
                        for (let g=0, loop=data.result.genres_loop, len=loop.length; g<len; ++g) {
                            genreList.push(buildLink("show_genre", loop[g].id, loop[g].genre, "browse"));
                            if (IS_MOBILE) {
                                genreListPlain.push(loop[g].genre);
                            }
                        }
                        view.detailedSubExtra=[(IS_MOBILE ? genreListPlain : genreList).join(SEPARATOR_HTML)];
                        if (IS_MOBILE) {
                            view.detailedSubExtra.push(genreList.join(SEPARATOR_HTML));
                        }
                    }
                }).catch(err => {
                });
            }
        }
        if (resp.canUseGrid && !resp.forceGrid) {
            view.currentActions.push({action:(view.grid.use ? USE_LIST_ACTION : USE_GRID_ACTION), weight:0});
        }
        if (view.current.id==TOP_FAVORITES_ID || (view.current.id!=ADV_SEARCH_ID && view.current.stdItem!=STD_ITEM_MAI && !item.id.startsWith(TOP_ID_PREFIX) && view.items.length>0)) {
            view.currentActions.push({action:SEARCH_LIST_ACTION, weight:5});
        }
        if (resp.numHeaders>1 && view.items.length>25) { // } && curitem.stdItem!=STD_ITEM_ARTIST && curitem.stdItem!=STD_ITEM_ALBUM) {
            view.currentActions.push({action:SCROLL_TO_ACTION, weight:4});
        }
        let itemHasPlayAction=undefined!=item.menu && item.menu[0]==PLAY_ACTION;
        if (undefined==item.stdItem && itemHasPlayAction && lmsOptions.playShuffle && view.items.length>1) {
            view.currentActions.push({action:INSERT_ACTION, weight:15});
            view.currentActions.push({action:PLAY_SHUFFLE_ACTION, weight:20});
        }
        if (resp.isMusicMix || (("albums"==command.command[0] && view.items.length>0 && command.params.find(elem => elem=="sort:random")))) {
            view.currentActions.push({action:RELOAD_ACTION, weight:-1});
            if (resp.isMusicMix && !queryParams.party) {
                view.currentActions.push({action:ADD_TO_PLAYLIST_ACTION, weight:50});
            }
        }
        if (canAddAlbumSort && view.command.command.length>0 && view.command.command[0]=="albums" && view.items.length>0) {
            var isNewSort = false; // is sort:new?
            var mskAllowAlbumSortsMenu = false; // is this albums, artist, albums, etc, but NOT "New Music"?
            // We want to allow sorts-menu for most places but not new, changed, and random.
            for (var i=0, len=view.command.params.length; i<len && canAddAlbumSort; ++i) {
                if (view.command.params[i].startsWith(SORT_KEY)) {
                    var sort=view.command.params[i].split(":")[1];
                    canAddAlbumSort=sort!="changed" && sort!="random";
                    if (sort=="new") {
                        isNewSort = true;
                    }
                } else if (view.command.params[i].startsWith("search:")) {
                    canAddAlbumSort=false;
                } else if (view.command.params[i]==MSK_ALLOW_ALBUM_SORTS_MENU) {
                    mskAllowAlbumSortsMenu = true;
                }
            }
            if (canAddAlbumSort && isNewSort && !mskAllowAlbumSortsMenu) {
                canAddAlbumSort = false;
            }
            if (canAddAlbumSort) {
                view.currentActions.push({action:ALBUM_SORTS_ACTION, weight:undefined==curitem.stdItem ? -1 : 10});
            }
        } else if ((view.current.stdItem==STD_ITEM_ALL_TRACKS || view.current.stdItem==STD_ITEM_COMPOSITION_TRACKS || view.current.id==ALL_TRACKS_ID) && view.command.command.length>0 && view.command.command[0]=="tracks" && view.items.length>0) {
            view.currentActions.push({action:TRACK_SORTS_ACTION, weight:50});
        }
        view.currentActions.sort(function(a, b) { return a.weight!=b.weight ? a.weight<b.weight ? -1 : 1 : titleSort(a, b) });
        view.itemCustomActions = resp.itemCustomActions;
        if (item.id.startsWith(SEARCH_ID)) {
            if (view.items.length>0 && view.items[0].id.startsWith("track_id:")) {
                view.tbarActions=[SEARCH_LIB_ACTION, ADD_ALL_ACTION, PLAY_ALL_ACTION];
            } else {
                view.tbarActions=[SEARCH_LIB_ACTION];
            }
        } else if (item.id==RANDOM_MIX_ID) {
            view.currentActions=[{action:NEW_RANDOM_MIX_ACTION}, {action:view.grid.use ? USE_LIST_ACTION : USE_GRID_ACTION}, {action:SEARCH_LIST_ACTION}];
        } else if ((SECTION_PLAYLISTS==view.current.section || SECTION_FAVORITES==view.current.section) && view.current.id.startsWith("playlist_id:") && view.items.length>0 && undefined!=view.items[0].stdItem) {
            view.tbarActions=[ADD_ACTION, PLAY_ACTION];
            view.currentActions=browseActions(view, resp.items.length>0 ? item : undefined, {}, resp.items.length);
            view.currentActions.unshift({action:SEARCH_LIST_ACTION, weight:1});
            view.currentActions.sort(function(a, b) { return a.weight!=b.weight ? a.weight<b.weight ? -1 : 1 : titleSort(a, b) });
        } else if (SECTION_FAVORITES==view.current.section && view.current.isFavFolder) {
            view.tbarActions=[ADD_FAV_FOLDER_ACTION, ADD_FAV_ACTION];
        } else if (view.current.stdItem==STD_ITEM_MAI && view.history.length>0 && view.history[view.history.length-1].current.stdItem==STD_ITEM_ALBUM) {
            view.tbarActions=[ADD_ACTION, PLAY_ACTION];
            // We are showing album review, copy some of the album's actions into this view's actions...
            view.currentActions=[];
            let foundPlay = false;
            for (let a=0, loop=view.history[view.history.length-1].currentActions, len=loop.length; a<len; ++a) {
                if (foundPlay || loop[a].action==INSERT_ACTION) {
                    foundPlay = true;
                    view.currentActions.push(loop[a]);
                }
            }
        } else if (view.allTracksItem || ("tracks"==command.command[0] && item.id.startsWith("currentaction:"))) {
            view.tbarActions=[ADD_ALL_ACTION, PLAY_ALL_ACTION];
        } else if (view.items.length>0 && view.items[0].type!="html" && !(view.current && view.current.isPodcast) && (itemHasPlayAction || addAndPlayAllActions(command, view.items))) {
            if (view.current && view.current.menu) {
                for (var i=0, len=view.current.menu.length; i<len; ++i) {
                    if (view.current.menu[i]==ADD_ACTION || view.current.menu[i]==PLAY_ACTION) {
                        view.tbarActions=[ADD_ACTION, PLAY_ACTION];
                        break;
                    }
                }
            }

            // No menu actions? If have 1..2000 audio tracks, add a PlayAll/AddAll to toolbar. view will add each item individually
            let trackLimit = resp.items.length>0 && (""+resp.items[0].id).startsWith("track_id:") ? 0 : 2000;
            if (view.tbarActions.length==0 && (trackLimit==0 || (resp.numAudioItems>0 && resp.numAudioItems<=trackLimit)) &&
                (!item.id || !item.id.startsWith(TOP_ID_PREFIX)) &&
                ((view.command.command.length>0 && (ALLOW_ADD_ALL.has(view.command.command[0]) || MIXER_APPS.has(view.command.command[0]))) ||
                 (resp.items[0].presetParams && resp.items[0].presetParams.favorites_url && ALLOW_ADD_ALL.has(resp.items[0].presetParams.favorites_url.split(':')[0]))) ) {
                view.tbarActions=[ADD_ALL_ACTION, PLAY_ALL_ACTION];
            }

            // Select track -> More -> Album:AlbumTitle -> Tracks
            if (view.tbarActions.length==0 && view.current && ((view.current.actions && view.current.actions.play) || view.current.stdItem)) {
                view.tbarActions=[ADD_ACTION, PLAY_ACTION];
            }
        }

        // Ensure there is a divider before 'Play next'
        for (let a=0, loop=view.currentActions, len=loop.length; a<len; ++a) {
            if (loop[a].action==INSERT_ACTION) {
                if (a>0 && loop[a-1].action!=DIVIDER) {
                    loop.splice(a, 0, {action:DIVIDER});
                }
                break;
            }
        }
        // Ensure divider after last 'play' action, if it is not last in list
        let playActions = new Set([INSERT_ACTION, PLAY_SHUFFLE_ACTION, ADD_RANDOM_ALBUM_ACTION]);
        for (let a=0, loop=view.currentActions, len=loop.length; a<len; ++a) {
            if (a+1<len && playActions.has(loop[a].action) && !playActions.has(loop[a+1].action)) {
                if (loop[a+1].action!=DIVIDER) {
                    loop.splice(a+1, 0, {action:DIVIDER});
                }
                break;
            }
        }

        view.detailedSubInfo=resp.plainsubtitle ? resp.plainsubtitle : resp.years ? resp.years : "&nbsp;";
        view.historyExtra = undefined;
        // Add non-artist role before years display
        if ("albums"==command.command[0] && getField(command, "work_id:")<0) {
            let showRolePos = getField(command, "msk_show_role_id");
            let rolePos = showRolePos>=0 ? showRolePos : getField(command, "role_id:");
            if (rolePos>=0) {
                let roleName = roleDisplayName(command.params[rolePos].split(':')[1], showRolePos>=0);
                if (undefined!=roleName) {
                    view.historyExtra = roleName;
                    view.detailedSubInfo = resp.years ? roleName+SEPARATOR+view.detailedSubInfo : roleName;
                }
            }
        }

        view.detailedSubExtra = undefined;
        view.extraInfo = resp.extra;
        if (undefined!=resp.extra) {
            view.detailedSubExtra=resp.extra['genres'] ? [resp.extra['genres'].join(SEPARATOR_HTML)] : resp.extra['genres.plain'] ? [resp.extra['genres.plain'].join(SEPARATOR_HTML)] : undefined;
        }
        if ( (view.current && (view.current.stdItem==STD_ITEM_MAI || view.current.stdItem==STD_ITEM_MIX)) ||
             (1==view.items.length && ("text"==view.items[0].type || "html"==view.items[0].type)) ||
             (listingArtistAlbums && 0==view.items.length) /*Artist from online service*/ ) {
            // Check for artist bio / album review invoked from browse toolbar
            let parts = view.headerTitle.split(SEPARATOR);
            if (2==parts.length) {
                view.headerTitle = parts[0];
                view.headerSubTitle = parts[1];
                view.detailedSubInfo = resp.subtitle;
            } else {
                view.headerSubTitle = undefined;
            }
        } else if (resp.subtitle) {
            view.headerSubTitle=resp.subtitle;
        } else {
            view.headerSubTitle=0==view.listSize ? i18n("Empty") : i18np("1 Item", "%1 Items", view.listSize);
        }
        // In party mode only want to allow to add tracks.
        if (queryParams.party) {
            view.tbarActions=[];
            if (view.items.length>0 && undefined!=view.items[0].stdItem && STD_ITEM_TRACK!=view.items[0].stdItem &&
                STD_ITEM_ALBUM_TRACK!=view.items[0].stdItem && STD_ITEM_PLAYLIST_TRACK!=view.items[0].stdItem &&
                STD_ITEM_REMOTE_PLAYLIST_TRACK!=view.items[0].stdItem) {
                for (let i=0, loop=view.items, len=loop.length; i<len; ++i) {
                    loop[i].altStdItem = loop[i].stdItem;
                    loop[i].stdItem = undefined;
                }
                view.hoverBtns = false;
            }
        }

        if (addWorksRolesServices) {
            if (lmsOptions.listWorks && lmsOptions.showArtistWorks) {
                browseAddWorks(view, curitem);
            }
            browseGetRoles(view, curitem, resp.currentRoleIds);
            if (LMS_P_YT || view.onlineServices.length>0) {
                let actions = [];
                for (var i=0, loop=view.onlineServices, len=loop.length; i<len; ++i) {
                    var emblem = getEmblem(loop[i].toLowerCase()+':');
                    actions.push({title:/*!i81n*/'wimp'==loop[i] ? 'Tidal' : capitalize(loop[i]),
                                  svg:emblem ? emblem.name : undefined, id:loop[i], artist_id:artist_id});
                }
                if (LMS_P_YT) {
                    actions.push({title:/*NoTrans*/'YouTube', svg:'youtube',
                                do:{ command: ['youtube','items'], params:['want_url:1', 'item_id:3', 'search:'+title, 'menu:youtube']}});
                }
                browseReplaceAction(view, SERVICES_PLACEHOLDER, actions, i18n("Browse on %1"), i18n("Browse on"), "browse-on");
            }
        } else if (view.current && STD_ITEM_ONLINE_ARTIST==view.current.stdItem) {
            browseAddLibraryArtist(view, view.current.title);
        }
        // Issue #1231 Clicking on album link in queue, or now-playing, will browse tracks - but only show
        // current artist. LMS9.2 /might/ send an album_header with titles_loop - if so use that.
        if (undefined!=resp.listHeader && undefined!=view.current && view.current.stdItem==STD_ITEM_ALBUM) {
            view.current.subtitle = resp.listHeader.title_names.join(SEPARATOR)
            view.current.artists = resp.listHeader.title_names;
            view.current.artist_ids = resp.listHeader.title_ids;
            view.current.subtitleLinks = undefined;
            if ((!IS_MOBILE || lmsOptions.touchLinks) && undefined!=resp.listHeader.title_ids &&
                resp.listHeader.title_ids.length==resp.listHeader.title_names.length) {
                let links = [];
                for (let i=0, names=resp.listHeader.title_names, ids=resp.listHeader.title_ids, len=names.length; i<len; ++i) {
                    links.push(buildLink("show_artist", ids[i], names[i], "browse"));
                }
                view.current.subtitleLinks = links.join(SEPARATOR_HTML);
            }
        }
        view.$nextTick(function () {
            view.setBgndCover();
            view.filterJumplist();
            view.layoutGrid(true);
            browseSetScroll(view);
        });

        if (view.items.length==0) {
            browseHandleNextWindow(view, item, command, resp, false, true);
        }
    }
}

function browseReplaceAction(view, id, actions, singleText, multiText, key) {
    for (let i=view.currentActions.length-1; i>=0; --i) {
        if (undefined!=view.currentActions[i].id && view.currentActions[i].id==id) {
            let insertPos = i;
            // Remove current entry
            view.currentActions.splice(i, 1);

            // Add actions, if applicable
            if (undefined!=actions && actions.length>=1) {
                if (1==actions.length) {
                    var copy = JSON.parse(JSON.stringify(actions[0]));
                    copy.title = singleText.replace("%1", copy.title);
                    view.currentActions.splice(i, 0, copy);
                } else {
                    view.currentActions.splice(i, 0, {action:GROUP, title:multiText, actions:actions, key:key, expanded:getLocalStorageBool(key+"-expanded", false)});
                }
            }
            return insertPos;
        }
    }
    return -1;
}

// The other direction of "Browse on": from a service's artist to the one of the same name in the library, if there is one
function browseAddLibraryArtist(view, name) {
    let actions = view.currentActions; // Also those of this page if another one is shown by the time of the response
    let params = ["search:"+name];
    browseAddLibId(view, params);
    lmsCommand("", ["artists", 0, LMS_BATCH_SIZE].concat(params)).then(({data}) => {
        let artist = browseFindArtist(data && data.result ? data.result.artists_loop : undefined, name);
        if (undefined!=artist) {
            actions.unshift({title:i18n("Browse in library"), svg:"library-music-outline", libraryArtist:artist});
        }
    }).catch(err => {
        logError(err);
    });
}

// LMS finds all artists that have the words in their name
function browseFindArtist(artists, name) {
    return undefined==artists ? undefined : artists.find(a => a.artist.toLowerCase()==name.toLowerCase());
}

function browseGetRoles(view, curitem, currentRoleIds) {
    let id = view.current.id;
    let command = {command:['roles'], params:[curitem.id]};
    const artistRoles = new Set([TRACK_ARTIST_ROLE, ALBUM_ARTIST_ROLE, ARTIST_ROLE]);
    browseAddLibId(view, command.params);
    lmsList('', command.command, command.params, 0, LMS_BATCH_SIZE, true, view.nextReqId()).then(({data}) => {
        logJsonMessage("RESP", data);
        let actions = [];
        let haveComposerRole = false;
        if (id==view.current.id && data.result && undefined!=data.result.roles_loop) {
            // Create lists of artist and non-artist roles
            let validArtistRoleIds = [];
            let otherRoles = []
            for (let r=0, loop=data.result.roles_loop, len=loop.length; r<len; ++r) {
                let rid = parseInt(loop[r].role_id);
                if (artistRoles.has(rid)) {
                    validArtistRoleIds.push(rid);
                } else {
                    otherRoles.push(rid);
                }
            }

            // Add artist entry, if current view has non-artist role
            if (validArtistRoleIds.length>0 && otherRoles.length>0) {
                let viewHasNonArtist = currentRoleIds.size==0;
                if (!viewHasNonArtist) {
                    for (const rid of currentRoleIds) {
                        if (!artistRoles.has(rid)) {
                            viewHasNonArtist = true;
                            break;
                        }
                    }
                }

                if (viewHasNonArtist) {
                    let params = [ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER, curitem.id, 'role_id:'+validArtistRoleIds.join(','), 'msk_show_role_id:'+ARTIST_ROLE];
                    browseAddLibId(view, params);
                    actions.push({title:roleDisplayName(ARTIST_ROLE, true), svg:'artist', do:{ command: ['albums'], params: params}, weight:81, stdItem:STD_ITEM_ARTIST, udr:ARTIST_ROLE});
                }
            }

            // Add other non-artist roles
            for (let r=0, loop=otherRoles, len=loop.length; r<len; ++r) {
                let rid = loop[r];
                // Don't show role menu item for a role used for this request
                if (undefined!=currentRoleIds && currentRoleIds.has(rid)) {
                    continue;
                }
                let params = [ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER, curitem.id, 'role_id:'+rid];
                browseAddLibId(view, params);
                if (rid>=20) {
                    let udr = lmsOptions.userDefinedRoles[rid];
                    if (undefined!=udr) {
                        actions.push({title:udr.name, svg:'role-'+udr.role, do:{ command: ['albums'], params: params}, weight:81, stdItem:STD_ITEM_ARTIST, udr:rid});
                    }
                } else {
                    let title = roleDisplayName(rid, true);
                    let svg = '';
                    if (BAND_ARTIST_ROLE==rid) {
                        svg = 'role-band';
                    } else if (COMPOSER_ARTIST_ROLE==rid) {
                        svg = 'composer';
                        haveComposerRole = true;
                    } else if (CONDUCTOR_ARTIST_ROLE==rid) {
                        svg = 'conductor';
                    } else {
                        continue;
                    }
                    actions.push({title:title, svg:svg, do:{ command: ['albums'], params: params}, weight:81, stdItem:STD_ITEM_ARTIST, udr:rid});
                }
            }
            if (actions.length>0) {
                actions.sort(titleSort);
            }
        }
        let pos = browseReplaceAction(view, ROLES_PLACEHOLDER, actions, i18n("Browse by %1"), i18n("Browse by"), "browse-by");
        if (haveComposerRole && pos>=0) {
            var params = [SORT_KEY+TRACK_SORT_PLACEHOLDER, PLAYLIST_TRACK_TAGS, curitem.id, 'role_id:2', 'material_skin_artist:'+curitem.title, 'material_skin_compositions:1']; 
            browseAddLibId(view, params);
            view.currentActions.splice(pos, 0, ({title:i18n('Compositions'), svg:'compositions', do:{ command: ['tracks'], params: params}, weight:81, stdItem:STD_ITEM_COMPOSITION_TRACKS, udr:2}));
        }
    }).catch(err => {
        // Remove placeholder
        console.log(err);
        browseReplaceAction(view, ROLES_PLACEHOLDER);
    });
}

function browseAddWorks(view, curitem) {
    // Prevent flicker by not adding any albums, etc, until works list loaded
    let id = view.current.id;
    let orig = [];
    orig.push.apply(orig, view.items);
    view.items = [];
    let command = {command:['works'], params:[curitem.id]};
    browseAddLibId(view, command.params);
    addParentParams(view.command, command, false);
    lmsList('', command.command, command.params, 0, LMS_BATCH_SIZE, true, view.nextReqId()).then(({data}) => {
        logJsonMessage("RESP", data);
        if (id==view.current.id) {
            var resp = parseBrowseResp(data, view.current, view.options);
            if (resp.items.length>0) {
                let haveHeader = orig[0].header;
                let items = resp.items;
                let jumplist = resp.jumplist;
                if (!haveHeader) {
                    let existing = orig.length;
                    let key = orig[0].filter.substring(FILTER_PREFIX.length);
                    if (isEmpty(key)) {
                        key = 'ALBUM';
                    }
                    let icon = releaseTypeIcon(key);
                    jumplist.push({key:SECTION_JUMP, index:items.length, header:true, icon:icon});
                    items.push({title:releaseTypeHeader(key)+" ("+existing+")", id:FILTER_PREFIX+key, header:true,
                                icon:icon.icon, svg:icon.svg,
                                menu:[PLAY_ALL_ACTION, INSERT_ALL_ACTION, PLAY_SHUFFLE_ALL_ACTION, ADD_ALL_ACTION], count:existing});
                }
                let offset = items.length;
                for (let i=0, loop=view.jumplist, len=loop.length; i<len; ++i) {
                    loop[i].index+=offset;
                    jumplist.push(loop[i]);
                }
                items.push.apply(items, orig);
                view.items = items;
                view.jumplist = jumplist;
                view.headerSubTitle = resp.subtitle + SEPARATOR + view.headerSubTitle;
                view.listSize = view.items.length;
            } else {
                // No works, just use original list
                view.items = orig;
            }

            view.$nextTick(function () {
                view.filterJumplist();
                view.layoutGrid(true);
            });
        }
    }).catch(err => {
    });
}

function browseHandleTextClickResponse(view, item, command, data, isMoreMenu) {
    var resp = parseBrowseResp(data, item, view.options);
    if (browseHandleNextWindow(view, item, command, resp, isMoreMenu)) {
        return;
    }
    if (command.command.length>3 && command.command[1]=="playlist" && command.command[2]=="play") {
        bus.$emit('showMessage', item.title);
        browseGoBack(view, true);
    } else if (resp.items && (resp.items.length>0 || (command.command.length>1 && command.command[0]=="favorites" && command.command[1]=="items"))) {
        browseHandleListResponse(view, item, command, resp);
    } else if (command && command.command && command.command[0]=='globalsearch') {
        bus.$emit('showMessage', i18n('No results found'));
    }
}

function browseSetScroll(view) {
    if (view.next!=undefined && undefined!=view.current && view.next.id==view.current.id) {
        setScrollTop(view, view.next.pos);
    } else {
        setScrollTop(view, 0);
    }
    view.next = undefined;
}

function browseClick(view, item, index, event, ignoreOpenMenu) {
    if (view.$store.state.desktopLayout && !view.$store.state.pinQueue && view.$store.state.showQueue) {
        view.$store.commit('setShowQueue', false);
        return;
    }
    if (view.fetchingItem!=undefined || "html"==item.type) {
         return;
    }
    if (!item.isListItemInMenu && !ignoreOpenMenu) {
        if (view.menu.show) {
            view.menu.show=false;
            return;
        }
        if (view.$store.state.visibleMenus.size>0) {
            return;
        }
    }
    if ("search"==item.type || "entry"==item.type) {
        if (view.grid.use || view.useRecyclerForLists) {
            promptForText(item.title, "", "").then(resp => {
                if (resp.ok && resp.value && resp.value.length>0) {
                    view.entry(item, resp.value);
                }
            });
        }
        return;
    }
    if (item.header) {
        if (item.slimbrowse) {
            if (!item.actions && !item.addAction) {
                return;
            }
        } else {
            if (item.allItems && item.allItems.length>0) { // Clicking on 'X Artists' / 'X Albums' / 'X Tracks' search header
                browseItemMenu(view, item, index, event);
            } else if (view.selection.size>0) {
                view.select(item, index, event);
            } else {
                browseItemMenu(view, item, index, event);
            }
            return;
        }
    }
    if (view.selection.size>0) {
        let clickX = event['pageX'] || event.clientX;
        if (clickX==undefined && event.touches) {
            clickX = event.touches[0].pageX;
        }
        let listRight = view.scrollElement.getBoundingClientRect().right;
        if (clickX>(listRight-64)) {
            browseItemMenu(view, item, index, event);
        } else {
            view.select(item, index, event);
        }
        return;
    }
    if (undefined!=item.onlineLink) {
        browseOnlineTrack(view, item.onlineLink.track, item.onlineLink.act, item.onlineLink.name, 'browse', item.onlineLink.libId);
        return;
    }
    if (item.isPinned) {
        if (item.custom) {
            performCustomAction(item, view.$store.state.player, null);
            return;
        }
        if (undefined!=item.url && "extra"!=item.type) { // Radio
            browseItemMenu(view, item, index, event);
            return;
        }
        if ("settingsPlayer"==item.type) {
            bus.$emit('dlg.open', 'playersettingsplugin', view.playerId(), view.playerName(), item, false);
            return;
        }
    }
    if (item.currentAction) {
        view.currentAction(item, index);
        return;
    }
    if ("image"==item.type) {
        var images = [];
        for (var i=0, len=view.items.length; i<len; ++i) {
            images.push({url:view.items[i].src, title:view.items[i].title});
        }
        bus.$emit('dlg.open', 'gallery', images, index);
        return;
    }
    let isFavouritePlaylist = item.section==SECTION_FAVORITES && item.presetParams && item.presetParams.favorites_url && item.presetParams.favorites_url.startsWith("file:///") && item.presetParams.favorites_url.endsWith(".m3u");
    if (isAudioTrack(item) && !isFavouritePlaylist && !item.mskOnlyGoAction) {
        if (!view.clickTimer) {
            view.clickTimer = setTimeout(function () {
                view.clickTimer = undefined;
                browseItemMenu(view, item, index, event);
            }.bind(view), LMS_DOUBLE_CLICK_TIMEOUT);
        } else {
            clearTimeout(view.clickTimer);
            view.clickTimer = undefined;
            browseItemAction(view, PLAY_ACTION, item, index, event);
        }
        return;
    }
    if (isTextItem(item) && !item.id.startsWith(TOP_ID_PREFIX) && !item.id.startsWith(MUSIC_ID_PREFIX)) {
        if (view.canClickText(item)) {
            view.doTextClick(item);
        }
        return;
    }
    if (item.type=="extra") {
        if (view.$store.state.player) {
            bus.$emit('dlg.open', 'iframe', item.url+'player='+view.$store.state.player.id, item.title+SEPARATOR+view.$store.state.player.name, undefined, IFRAME_HOME_NAVIGATES_BROWSE_HOME);
        } else {
            bus.$emit('showError', undefined, i18n("No Player"));
        }
        return;
    }
    if (view.$store.state.pageAnimations && undefined!=window.pageZoomClicked) {
        pageZoomClicked(item, event);
    }
    let browseAlbumId = undefined; // Used in call to 'browseLibraryAlbumId' below...
    if (TOP_MYMUSIC_ID==item.id) {
        browseAddHistory(view);
        view.items = view.myMusic;
        view.myMusicMenu();
        view.headerTitle = stripLinkTags(item.title);
        view.headerSubTitle = i18n("Browse music library");
        view.current = item;
        browseSetScroll(view);
        view.isTop = false;
        view.tbarActions=[];
        view.grid = {allowed:true, use:view.$store.state.gridPerView ? isSetToUseGrid(GRID_OTHER) : view.grid.use, numColumns:0, ih:GRID_MIN_HEIGHT, rows:[], few:false, haveSubtitle:true, multiSize:false, type:GRID_STANDARD};
        view.currentActions=[{action:VLIB_ACTION}, {action:(view.grid.use ? USE_LIST_ACTION : USE_GRID_ACTION)}];
        if (!view.$store.state.browseSearch) {
            view.currentActions.push({action:SEARCH_LIB_ACTION});
        }
        view.layoutGrid(true);
    } else if (MUSIC_ID_PREFIX+'myMusicWorks'==item.id) {
        browseAddWorksCategories(view, item);
    } else if (RANDOM_MIX_ID==item.id) {
        view.fetchItems({command:["material-skin", "rndmix", "act:list"], params:[]}, item);
    } else if (START_RANDOM_MIX_ID==item.id) {
        bus.$emit('dlg.open', 'rndmix', undefined, true);
    } else if (STD_ITEM_GENRE==item.stdItem && view.current && (getField(item, "genre_id") || getField(item, "year"))) {
        browseAddCategories(view, item, true);
    } else if (item.actions && item.actions.go && item.actions.go.params && item.actions.go.params.genre_id && item.actions.go.params.mode=='artists' && item.title.indexOf(': ')>0) {
        // Genre from 'More' menu?
        browseAddCategories(view, {id:'genre_id:'+item.actions.go.params.genre_id, title:item.title.split(': ')[1], image:item.image}, true);
    } else if (STD_ITEM_YEAR==item.stdItem && view.current&& (getField(item, "genre_id") || getField(item, "year"))) {
        browseAddCategories(view, item, false);
    } else if (item.actions && item.actions.go && item.actions.go.params && item.actions.go.params.year && item.actions.go.params.mode=='albums' && item.title.indexOf(': ')>0) {
        // Year from 'More' menu?
        browseAddCategories(view, {id:'year:'+item.actions.go.params.year, title:item.title.split(': ')[1]}, false);
    } else if (SECTION_FAVORITES!=item.section && undefined==item.stdItem && undefined!=(browseAlbumId=browseLibraryAlbumId(item))) {
        browseOpenLibraryAlbum(view, item, index, browseAlbumId, event);
    } else if (item.weblink) {
        openWebLink(item);
    } else if (SECTION_FAVORITES==item.section && !item.isFavFolder && item.presetParams && item.presetParams.favorites_url &&
               (isFavouritePlaylist || item.presetParams.favorites_url.startsWith("db:"))) {
        if (item.presetParams.favorites_url.startsWith("db:year.id")) {
            let parts = item.presetParams.favorites_url.split("=");
            if (parts.length>=2) {
                parts = parts[1].split("&");
                browseAddCategories(view, {id:"year:"+parts[0], title:item.title, stdItem:STD_ITEM_YEAR}, true);
            } else {
                browseItemMenu(view, item, index, event);
            }
        } else {
            lmsCommand("", ["material-skin", "resolve", "fav_url:"+item.presetParams.favorites_url]).then(({data}) => {
                if (data && data.result) {
                    if (data.result.genre_id) {
                        browseAddCategories(view, {id:"genre_id:"+data.result.genre_id, title:item.title, image:item.image, stdItem:STD_ITEM_GENRE}, true);
                    } else if (data.result.album_id) {
                        if (data.result.work_id && data.result.composer_id) {
                            browseDoClick(view, {id:"album_id:"+data.result.album_id, work_id:data.result.work_id, performance:data.result.performance, composer_id:data.result.composer_id, title:item.title, subtitle:data.result.artist_name, image:item.image, images:item.images, stdItem:STD_ITEM_ALBUM, fromFav:true}, index, event);
                        } else if (data.result.artist_id) {
                            let itm = {id:"album_id:"+data.result.album_id, title:item.title, image:item.image, stdItem:STD_ITEM_ALBUM, fromFav:true};
                            if (data.result.artist_name) {
                                itm["subtitle"]=data.result.artist_name;
                            }
                            itm['multi'] = albumGroupingType(data.result.disc_count, data.result.group_count, data.result.contiguous_groups);
                            browseDoClick(view, itm, index, event);
                        } else {
                            browseDoClick(view, item, index, event);
                        }
                    } else if (data.result.artist_id) {
                        browseDoClick(view, {id:"artist_id:"+data.result.artist_id, title:item.title, image:item.image, stdItem:STD_ITEM_ARTIST, fromFav:true}, index, event);
                    } else if (data.result.work_id && data.result.composer_id) {
                        browseDoClick(view, {id:"work_id:"+data.result.work_id, composer_id:data.result.composer_id, title:item.title, image:item.image, images:item.images, stdItem:STD_ITEM_WORK}, index, event);
                    } else if (isFavouritePlaylist) {
                        if (data.result.playlist_id) {
                            browseDoClick(view, {id:"playlist_id:"+data.result.playlist_id, title:item.title, stdItem:STD_ITEM_PLAYLIST, section:item.section, image: item.image}, index, event);
                        } else {
                            browseItemMenu(view, item, index, event);
                        }
                    } else {
                        browseDoClick(view, item, index, event);
                    }
                }
            }).catch(err => {
                if (isFavouritePlaylist) {
                    browseItemMenu(view, item, index, event);
                } else {
                    browseDoClick(view, item, index, event);
                }
            });
            return;
        }
    } else {
        browseDoClick(view, item, index, event);
    }
}

// Album ID of a plugin item (e.g. a 3rd party home row) whose 'go' action just lists the tracks of a library album.
function browseLibraryAlbumId(item) {
    let go = item.actions ? item.actions.go : undefined;
    if (undefined==go || undefined==go.cmd || go.cmd.length!=2 || go.cmd[0]!="browselibrary" || go.cmd[1]!="items" ||
        undefined==go.params || go.params.mode!="tracks" || undefined==go.params.album_id) {
        return undefined;
    }
    // Any other parameter (artist, role, work, etc.) filters the tracks, so is not a plain album listing.
    for (let key in go.params) {
        if (key!="mode" && key!="album_id" && key!="library_id" && key!="menu") {
            return undefined;
        }
    }
    return go.params.album_id;
}

// Open such an item as if it came from Material's own album lists, so that it gets the same album view (header
// with artists, genres, and year).
function browseOpenLibraryAlbum(view, item, index, browseAlbumId, event) {
    view.fetchingItem = item.id;
    browseFetchLibraryAlbum(view, browseAlbumId, album => {
        // Not in the current library? Use the item's own action.
        browseDoClick(view, undefined==album ? item : album, index, event);
    }, () => {
        view.fetchingItem = undefined;
    });
}

// Look up a library album as Material's own album item, and call 'found' with it - or with undefined if it can't be
// found, or none of its tracks are in the current library. 'found' is not called if a newer request has been made
// meanwhile (the user has moved on). 'done', if given, is always called first.
function browseFetchLibraryAlbum(view, browseAlbumId, found, done) {
    let albumId = "album_id:"+browseAlbumId;
    let params = [albumId, lmsOptions.showAllArtists ? ALBUM_TAGS_ALL_ARTISTS : ALBUM_TAGS];
    // LMS ignores library_id when looking up an album by its ID, but the album view lists only the tracks in the
    // current library: count those, so that an album with none of its tracks in the library is not shown empty.
    let trackParams = [albumId];
    browseAddLibId(view, params);
    browseAddLibId(view, trackParams);
    let reqId = view.nextReqId();
    Promise.all([lmsList(view.playerId(), ["albums"], params, 0, 1, false, reqId),
                 lmsList(view.playerId(), ["tracks"], trackParams, 0, 1, false, reqId)]).then(([albums, tracks]) => {
        if (undefined!=done) {
            done();
        }
        if (!view.isCurrentReq(albums.data)) {
            return;
        }
        let resp = parseBrowseResp(albums.data, undefined, view.options);
        let inLibrary = undefined!=tracks.data && undefined!=tracks.data.result && parseInt(tracks.data.result.count)>0;
        found(inLibrary && undefined!=resp && 1==resp.items.length && STD_ITEM_ALBUM==resp.items[0].stdItem ? resp.items[0] : undefined);
    }).catch(err => {
        if (undefined!=done) {
            done();
        }
        logError(err, ["albums"], params);
        found(undefined);
    });
}

function browseDoClick(view, item, index, event) {
    var command = browseBuildCommand(view, item);
    if (command.command.length>2 && command.command[1]=="playlist") {
        if (!item.menu || item.menu.length<1) { // No menu? Dynamic playlist? Just run command...
            lmsCommand(view.playerId(), command.params ? command.command.concat(command.params) : command.command).then(({data}) => {
                bus.$emit('showMessage', item.title);
            });
        } else {
            browseItemMenu(view, item, index, event);
        }
        return;
    }

    if (item.mapgenre) {
        var field = getField(command, "genre:");
        if (field>=0) {
            lmsCommand("", ["material-skin", "map", command.params[field]]).then(({data}) => {
                if (data.result.genre_id) {
                    command.params[field]="genre_id:"+data.result.genre_id;
                    view.fetchItems(command, item);
                }
            });
            return;
        }
    }
    if (item.isPinned && (item.id==COMPILATIONS_ID || item.id.endsWith("::"+COMPILATIONS_ID))) {
        var field = getField(command, "artist_id:");
        if (field>=0) {
            lmsCommand("", ["material-skin", "map", "va:1"]).then(({data}) => {
                if (data.result.artist_id) {
                    command.params[field]="artist_id:"+data.result.artist_id;
                    view.fetchItems(command, item);
                }
            });
            return;
        }
    }
    view.fetchItems(command, item);
}

function browseAddWorksCategories(view, item) {
    browseAddHistory(view);
    view.items=[];
    view.items.push({
        title: i18n("All Works"),
        command: ["works"],
        params: ['include_online_only_artists:1', "tags:s"],
        svg: "release-work",
        type: "group",
        id: MYMUSIC_WORKS_PREFIX+"aw"});
    view.items.push({
        title: i18n("Composers"),
        command: ["artists"],
        params: ["role_id:2", "work_id:-1", ARTIST_TAGS],
        svg: "composer",
        type: "group",
        id: MYMUSIC_WORKS_PREFIX+"ac"});
    view.items.push({
        title: i18n("Genres"),
        command: ["genres"],
        params: ["work_id:-1", "tags:s"],
        svg: "genre",
        type: "group",
        id: MYMUSIC_WORKS_PREFIX+"ag"});
    view.headerTitle = stripLinkTags(item.title);
    view.headerSubTitle = i18n("Select category");
    browseSetScroll(view);
    view.isTop = false;
    view.jumplist = view.filteredJumplist = [];
    view.grid = {allowed:true, use:view.$store.state.gridPerView ? isSetToUseGrid(GRID_OTHER) : view.grid.use, numColumns:0, ih:GRID_MIN_HEIGHT, rows:[], few:false, haveSubtitle:true, multiSize:false, type:GRID_STANDARD};
    view.currentActions=[];
    view.tbarActions=[];
    view.layoutGrid(true);
    view.current = item;
    view.currentActions.push({action:(view.grid.use ? USE_LIST_ACTION : USE_GRID_ACTION)});
    view.currentItemImage = item.image;
    view.setBgndCover();
}

function browseAddCategories(view, item, isGenre) {
    browseAddHistory(view);
    view.items=[];

    // check if there is a grandparent ID we should use.
    let alt_id = view.history.length<1 || !view.history[view.history.length-1].current ? undefined : originalId(view.history[view.history.length-1].current.id);
    if (undefined!=alt_id && (alt_id.includes("/") || alt_id[0]==item.id[0] || /*alt_id.startsWith("year:") ||*/ alt_id.startsWith("artist_id:") || alt_id.startsWith("album_id:") || alt_id.startsWith("track_id:"))) {
        alt_id = undefined;
    }

    view.fetchingItem = {id:item.id};
    lmsCommand("", ["material-skin", "browsemodes"]).then(({data}) => {
        view.fetchingItem = undefined;
        logJsonMessage("RESP", data);
        var resp = parseBrowseModes(view, data, isGenre ? item.id : undefined, isGenre ? undefined : item.id, alt_id, isGenre && undefined!=lmsOptions.classicalGenres && !lmsOptions.classicalGenres.has(item.title));
        var allTracks = { title: i18n("All Tracks"),
            command: ["tracks"],
            params: [item.id, trackTags(true)+"ely", SORT_KEY+TRACK_SORT_PLACEHOLDER],
            icon: "music_note",
            type: "group",
            id: ALL_TRACKS_ID,
            weight:100000000000};
        if (undefined!=alt_id) { allTracks.params.push(alt_id); }
        resp.other.push(allTracks);
        view.items = browseSortCategories(resp.items, resp.artist, resp.release, resp.other);
        view.headerTitle = stripLinkTags(item.title);
        view.headerSubTitle = i18n("Select category");
        browseSetScroll(view);
        view.isTop = false;
        view.jumplist = view.filteredJumplist = [];
        view.grid = {allowed:true, use:view.$store.state.gridPerView ? isSetToUseGrid(GRID_OTHER) : view.grid.use, numColumns:0, ih:GRID_MIN_HEIGHT, rows:[], few:false, haveSubtitle:true, multiSize:false, type:GRID_STANDARD};
        view.currentActions=[];
        view.tbarActions=[];
        view.layoutGrid(true);

        var custom = getCustomActions(isGenre ? "genre" : "year", false);
        if (undefined!=custom) {
            for (var i=0, len=custom.length; i<len; ++i) {
                custom[i].custom=true;
                view.currentActions.push(custom[i]);
            }
        }
        view.current = item;
        view.currentActions.push({action:(view.grid.use ? USE_LIST_ACTION : USE_GRID_ACTION)});
        view.currentItemImage = item.image;
        view.setBgndCover();
    }).catch(err => {
        console.log(err);
        view.fetchingItem = undefined;
    });
}

function browseItemAction(view, act, origItem, index, event, slimBrowseBaseActions) {
    if (view.$store.state.desktopLayout && !view.$store.state.pinQueue && view.$store.state.showQueue) {
        view.$store.commit('setShowQueue', false);
        if (SEARCH_LIB_ACTION!=act || !origItem || origItem.id!=SEARCH_SHORTCUT) {
            return;
        }
    }
    let item = undefined!=origItem && origItem.id.startsWith("currentaction:") ? browseGetCurrent(view) : origItem;

    if (act==SEARCH_LIST_ACTION) {
        view.searchActive=2;
    } else if (act==SEARCH_TEXT_ACTION) {
        bus.$emit('browse-search', view.menu.selection);
    } else if (act==COPY_ACTION) {
        copyTextToClipboard(view.menu.selection);
    } else if (act==SEARCH_LIB_ACTION) {
        if (view.$store.state.visibleMenus.size<1 || (origItem && origItem.id==SEARCH_SHORTCUT)) {
            setLocalStorageVal('search', '');
            view.searchActive = 1;
            setTimeout(function() {bus.$emit('search-initial')}, 50);
        }
    } else if (act===MORE_ACTION) {
        if (item.allItems && item.allItems.length>0) { // Clicking on 'X Artists' / 'X Albums' / 'X Tracks' search header
            browseAddHistory(view);
            view.items = item.allItems;
            view.headerSubTitle = item.subtitle;
            view.current = item;
            view.searchActive = 0;
            if (item.menu && item.menu.length>0 && item.menu[0]==PLAY_ALL_ACTION) {
                view.tbarActions=[ADD_ALL_ACTION, PLAY_ALL_ACTION];
            }
            browseSetScroll(view);
        } else if (item.isPodcast) {
            bus.$emit('dlg.open', 'iteminfo', item);
        } else {
            let cmd = browseBuildCommand(view, item, ACTIONS[act].cmd);
            cmd.ismore = true;
            view.fetchItems(cmd, item);
        }
    } else if (act===MORE_LIB_ACTION) {
        view.itemMoreMenu(item);
    } else if (act===ADD_HOME_LIST_ACTION) {
        addHomeList(view).catch(err => { logAndShowError(err); });
    } else if (act===REMOVE_HOME_LIST_ACTION) {
        removeHomeList(view);
    } else if (act===PIN_ACTION) {
        // If pinning a 'My Music' item, and we have virtual libraries (libraryName is only set if we do), then ask
        // user if we should save the library_id with the pinned item.
        if (RANDOM_MIX_ID!=item.id && undefined!=view.current && view.current.id==TOP_MYMUSIC_ID && view.libraryName && item.params && getField(item, "library_id:")<0) {
            confirm(i18n("Store current library with pinned item?")+
                    addNote(i18n("If you store the library when pinning then this library will always be used, regardless of changing the library in 'My Music'. If you elect not to store the library, then changing the library under 'My Music' will affect the items displayed within this pinned item.")),
                    i18n("With"), undefined, i18n("Without")).then(res => {
                if (1==res) {
                    var libId = view.currentLibId ? view.currentLibId : view.$store.state.library ? view.$store.state.library : LMS_DEFAULT_LIBRARY
                    var copy = JSON.parse(JSON.stringify(item));
                    copy.id=libId+"::"+item.id;
                    copy.title=item.title+SEPARATOR+view.libraryName;
                    copy.title=item.title;
                    copy.libname=view.libraryName;
                    copy.params.push("library_id:"+libId);
                    browsePin(view, copy, true);
                } else if (2==res) {
                    browsePin(view, item, true);
                }
            });
        } else {
            browsePin(view, item, true);
        }
    } else if (act===UNPIN_ACTION) {
        browsePin(view, item, false);
    } else if (act===RENAME_ACTION) {
        promptForText(i18n("Rename"), item.title, item.title, i18n("Rename")).then(resp => {
            if (resp.ok && resp.value && resp.value.length>0 && resp.value!=item.title) {
                if (item.isPinned) {
                    item.title=resp.value;
                    view.saveTopList();
                } else {
                    var command = SECTION_PLAYLISTS==item.section
                                    ? ["playlists", "rename", item.id, "newname:"+resp.value]
                                    : ["favorites", "rename", item.id, "title:"+resp.value];

                    lmsCommand(view.playerId(), command).then(({data}) => {
                        logJsonMessage("RESP", data);
                        view.refreshList();
                    }).catch(err => {
                        logAndShowError(err, i18n("Rename failed"), command);
                        view.refreshList();
                    });
                }
            }
        });
    } else if (act==ADD_FAV_ACTION) {
        bus.$emit('dlg.open', 'favorite', 'add', {id:(view.current.id.startsWith("item_id:") ? view.current.id+"." : "item_id:")+view.items.length});
    } else if (act==EDIT_ACTION) {
        if (item.stdItem==STD_ITEM_RANDOM_MIX) {
            bus.$emit('dlg.open', 'rndmix', item.title, false);
        } else {
            bus.$emit('dlg.open', 'favorite', 'edit', item);
        }
    } else if (act==ADD_FAV_FOLDER_ACTION) {
        promptForText(ACTIONS[ADD_FAV_FOLDER_ACTION].title, undefined, undefined, i18n("Create")).then(resp => {
            if (resp.ok && resp.value && resp.value.length>0) {
                lmsCommand(view.playerId(), ["favorites", "addlevel", "title:"+resp.value, 
                                             (view.current.id.startsWith("item_id:") ? view.current.id+"." : "item_id:")+view.items.length]).then(({data}) => {
                    logJsonMessage("RESP", data);
                    view.refreshList();
                }).catch(err => {
                    logAndShowError(err, i18n("Failed"), command);
                });
            }
        });
    } else if (act===DELETE_ACTION) {
        confirm(i18n("Delete '%1'?", item.title), i18n('Delete')).then(res => {
            if (res) {
                if (item.id.startsWith("playlist_id:") || item.stdItem==STD_ITEM_RANDOM_MIX) {
                    view.clearSelection();
                    var command = item.stdItem==STD_ITEM_RANDOM_MIX
                                    ? ["material-skin", "rndmix", "act:delete", "name:"+item.title]
                                    : ["playlists", "delete", item.id];
                    lmsCommand(view.playerId(), command).then(({data}) => {
                        logJsonMessage("RESP", data);
                        view.refreshList();
                        // Un-pin if pinned
                        for (var i=0, len=view.top.length; i<len; ++i) {
                            if (view.top[i].id == (item.isRadio ? item.presetParams.favorites_url : item.id)) {
                                browseUnpin(view, item, i);
                                break;
                            }
                        }
                    }).catch(err => {
                        logAndShowError(err, item.stdItem==STD_ITEM_RANDOM_MIX ? i18n("Failed to delete mix!") : i18n("Failed to delete playlist!"), command);
                    });
                }
            }
        });
    } else if (act==REMOVE_ACTION) {
        confirm(i18n("Remove '%1'?", item.title), i18n('Remove')).then(res => {
            if (res) {
                view.clearSelection();
                lmsCommand(view.playerId(), ["playlists", "edit", "cmd:delete", view.current.id, "index:"+index]).then(({data}) => {
                    logJsonMessage("RESP", data);
                    view.refreshList();
                }).catch(err => {
                    logAndShowError(err, i18n("Failed to remove '%1'!", item.title), command);
                });
            }
        });
    } else if (act==ADD_TO_FAV_ACTION) {
        updateItemFavorites(item);
        var favUrl = item.favUrl ? item.favUrl : item.url;
        var favIcon = item.favIcon;
        var favType = SECTION_PODCASTS==item.section ? "link" : "audio";
        var favTitle = item.favTitle ? item.favTitle : item.origTitle ? item.origTitle : item.title;

        if (item.presetParams && item.presetParams.favorites_url) {
            favUrl = item.presetParams.favorites_url;
            favIcon = item.presetParams.icon;
            if (SECTION_PODCASTS!=item.section) {
                favType = item.presetParams.favorites_type;
            }
            if (item.presetParams.favorites_title) {
                favTitle = item.presetParams.favorites_title;
            }
        }

        var command = ["favorites", "exists", favUrl];
        lmsCommand(view.playerId(), command).then(({data})=> {
            logJsonMessage("RESP", data);
            if (data && data.result && data.result.exists==1) {
                bus.$emit('showMessage', i18n("Already in favorites"));
            } else {
                command = ["favorites", "add", "url:"+favUrl, "title:"+favTitle];
                if (favType) {
                    command.push("type:"+favType);
                }
                if ("group"==item.type) {
                    command.push("hasitems:1");
                }
                if (favIcon) {
                    command.push("icon:"+favIcon);
                }
                if (item.presetParams) {
                    let stdFavParams = new Set(["url", "title", "type", "icon", "favorites_url", "favorites_type", "favorites_title"]);
                    for (var key in item.presetParams) {
                        if (!stdFavParams.has(key)) {
                            command.push(key+":"+item.presetParams[key]);
                        }
                    }
                }
                lmsCommand(view.playerId(), command).then(({data})=> {
                    logJsonMessage("RESP", data);
                    bus.$emit('showMessage', i18n("Added to favorites"));
                    bus.$emit('refreshFavorites');
                }).catch(err => {
                    logAndShowError(err, i18n("Failed to add to favorites!"), command);
                });
            }
        }).catch(err => {
            bus.$emit('showMessage', i18n("Failed to add to favorites!"));
            logError(err, command);
        });
    } else if (act===REMOVE_FROM_FAV_ACTION || act==DELETE_FAV_FOLDER_ACTION) {
        var id = SECTION_FAVORITES==(item.ihe ? item.section : view.current.section) ? originalId(item.id) : "url:"+(item.presetParams && item.presetParams.favorites_url ? item.presetParams.favorites_url : item.favUrl);
        if (undefined==id) {
            return;
        }
        confirm(act===REMOVE_FROM_FAV_ACTION ? i18n("Remove '%1' from favorites?", item.title)
                                             : i18n("Delete '%1'?", item.title)+addNote(i18n("This will remove the folder, and any favorites contained within.")),
                act===REMOVE_FROM_FAV_ACTION ? i18n('Remove') : i18n("Delete")).then(res => {
            if (res) {
                view.clearSelection();
                var command = id.startsWith("url:") ? ["material-skin", "delete-favorite", id] : ["favorites", "delete", id];
                lmsCommand(view.playerId(), command).then(({data}) => {
                    logJsonMessage("RESP", data);
                    bus.$emit('refreshFavorites');
                    if (SECTION_FAVORITES==(item.ihe ? item.section : view.current.section)) {
                        view.refreshList();
                    }
                }).catch(err => {
                    logAndShowError(err, i18n("Failed to remove favorite!"), command);
                });
            }
        });
    } else if (act===MOVE_FAV_TO_PARENT_ACTION) {
        view.clearSelection();
        var parent = item.id.replace("item_id:", "").split(".");
        parent.pop();
        parent.pop();
        if (parent.length>0) {
            parent=parent.join(".");
            parent+=".0";
        } else {
            parent="0";
        }
        var command = ["favorites", "move", item.id.replace("item_id:", "from_id:"), "to_id:"+parent];
        lmsCommand(view.playerId(), command).then(({data}) => {
            logJsonMessage("RESP", data);
            browseGoBack(view, true);
        }).catch(err => {
            logAndShowError(err, i18n("Failed to move favorite!"), command);
        });
    } else if (act===ADD_RANDOM_ALBUM_ACTION) {
        let params = [];
        let itm = item;
        if (item.header) {
            let items = [];
            for (var i=index+1, len=view.items.length; i<len; ++i) {
                if (view.items[i].header) {
                    break;
                }
                items.push(view.items[i]);
            }
            itm = items[1==items.length ? 0 : Math.floor(Math.random()*items.length)];
        }
        buildStdItemCommand(itm, view.command).params.forEach(p => { if (!p.startsWith("sort:") && !p.startsWith("tags:")) { params.push(p); } });
        params=browseReplaceCommandTerms(view, {command:[], params:params}).params;
        params.push(SORT_KEY+"random");
        params.push(ALBUM_TAGS);
        lmsList(view.playerId(), ["albums"], params, 0, 1).then(({data}) => {
            var resp = parseBrowseResp(data, view.current, view.options);
            if (resp.items.length>0 && resp.items[0].id) {
                var item = resp.items[0];
                var command = ["playlistcontrol", "cmd:add", originalId(item.id)];
                var genrePos = lmsOptions.noGenreFilter ? -1 : getField({params:params}, "genre_id:");
                if (genrePos>=0) {
                    command.push(params[genrePos]);
                }
                lmsCommand(view.playerId(), command).then(({data}) => {
                    bus.$emit('refreshStatus');
                    bus.$emit('showMessage', i18n("Appended '%1' to the play queue", item.title));
                }).catch(err => {
                    bus.$emit('showError', err);
                    logError(err, command);
                });
            } else {
                bus.$emit('showError', undefined, i18n("Failed to find an album!"));
            }
        }).catch(err => {
            logAndShowError(err, undefined, ["albums"], params, 0, 1);
        });
    } else if (SELECT_ACTION===act) {
        if (item.header) {
            for (var i=index+1, len=view.items.length; i<len; ++i) {
                if (view.items[i].header) {
                    break;
                }
                browseItemAction(view, act, view.items[i], i);
            }
            return;
        }
        if (!view.selection.has(index)) {
            if (!browseCanSelect(view.items[index])) {
                return;
            }
            if (0==view.selection.size) {
                bus.$emit('browseSelection', true);
            }
            view.selection.add(index);
            view.selectionDuration += itemDuration(view.items[index]);
            item.selected = true;
            forceItemUpdate(view, item);
            if (event && (event.shiftKey || event.ctrlKey) && undefined!=view.lastSelect && index!=view.lastSelect) {
                for (var i=view.lastSelect<index ? view.lastSelect : index, stop=view.lastSelect<index ? index : view.lastSelect, len=view.items.length; i<=stop && i<len; ++i) {
                    view.itemAction(SELECT_ACTION, view.items[i], i);
                }
            }
        }
        view.lastSelect = index;
    } else if (UNSELECT_ACTION===act) {
        view.lastSelect = undefined;
        if (view.selection.has(index)) {
            view.selection.delete(index);
            view.selectionDuration -= itemDuration(view.items[index]);
            item.selected = false;
            forceItemUpdate(view, item);
            if (0==view.selection.size) {
                bus.$emit('browseSelection', false);
            }
        }
    } else if (MOVE_HERE_ACTION==act) {
        if (view.selection.size>0 && !view.selection.has(index)) {
            bus.$emit('movePlaylistItems', view.current.id, Array.from(view.selection).sort(function(a, b) { return a<b ? -1 : 1; }), index);
            view.clearSelection();
        }
    } else if (RATING_ACTION==act) {
        bus.$emit('dlg.open', 'rating', [item.id], item.rating);
    } else if (PLAY_PLAYLIST_ACTION==act && canPlayListFromItem(item)) {
        browsePlayListFromItem(view, item, slimBrowseBaseActions);
    } else if (PLAY_ALBUM_ACTION==act || PLAY_PLAYLIST_ACTION==act) {
        if (item.filter && PLAY_PLAYLIST_ACTION!=act) { // From multi-disc, so need to adjust index
            var idx = index;
            for (var i=0, len=view.items.length; i<idx; ++i) {
                if (view.items[i].header) {
                    index--;
                }
            }
        }
        var command = browseBuildFullCommand(view, view.current, PLAY_ACTION);
        command.command.push("play_index:"+index);
        lmsCommand(view.playerId(), command.command).then(({data}) => {
            logJsonMessage("RESP", data);
            bus.$emit('refreshStatus');
            if (!view.$store.state.desktopLayout) {
                view.$store.commit('setPage', 'now-playing');
            }
        }).catch(err => {
            logAndShowError(err, undefined, command.command);
        });
    } else if (UNSUB_PODCAST_ACTION==act) {
        confirm(i18n("Unsubscribe from '%1'?", item.title), i18n("Unsubscribe")).then(res => {
            if (res) {
                lmsCommand("", ["material-skin", "delete-podcast", "pos:"+item.index, "name:"+item.title]).then(({data}) => {
                    view.refreshList();
                }).catch(err => {
                    logAndShowError(err, i18n("Failed to unsubscribe podcast!"), command);
                    view.refreshList();
                });
            }
        });
    } else if (ADD_ALL_ACTION==act || INSERT_ALL_ACTION==act || PLAY_ALL_ACTION==act || PLAY_DISC_ACTION==act || PLAY_SHUFFLE_ALL_ACTION==act) {
        if (view.current && ((item.id == view.current.id) || (view.current.id.startsWith("currentaction:") && !item.id.startsWith(FILTER_PREFIX)))) { // Called from subtoolbar => act on all items
            // 'More' of an album lists its details, not its tracks. So play the album itself.
            let isMore = undefined!=view.command && view.command.ismore && view.tbarActions.includes(PLAY_ACTION);
            let playItem = view.allTracksItem ? view.allTracksItem : isMore ? view.current : undefined;
            if (playItem) {
                view.itemAction(ADD_ALL_ACTION==act ? ADD_ACTION : INSERT_ALL_ACTION==act ? INSERT_ACTION : PLAY_SHUFFLE_ALL_ACTION==act ? PLAY_SHUFFLE_ACTION : PLAY_ACTION, playItem);
            } else {
                browseDoList(view, view.items, act);
                bus.$emit('showMessage', i18n("Adding tracks..."));
            }
        } else { // Need to filter items...
            var itemList = [];
            var isFilter = item.id.startsWith(FILTER_PREFIX) || PLAY_DISC_ACTION==act; // MultiCD's have a 'filter' so we can play a single CD
            var check = isFilter ? (PLAY_DISC_ACTION==act ? item.filter : originalId(item.id)) : (SEARCH_ID==item.id && view.items[0].id.startsWith("track") ? "track_id" : "album_id");
            var list = item.allItems && item.allItems.length>0 ? item.allItems : view.items;
            var itemIndex = undefined;
            for (var i=0, len=list.length; i<len; ++i) {
                if ((isFilter ? list[i].filter==check : list[i].id.startsWith(check))) {
                    if (INSERT_ALL_ACTION==act) {
                        itemList.unshift(list[i]);
                    } else {
                        if (PLAY_DISC_ACTION == act && list[i].id == item.id) {
                            itemIndex = itemList.length;
                        }
                        itemList.push(list[i]);
                    }
                } else if (itemList.length>0) {
                    break;
                }
            }

            if (itemList.length>0) {
                browseDoList(view, itemList, act, itemIndex);
                bus.$emit('showMessage', isFilter || item.id.endsWith("tracks") ? i18n("Adding tracks...") : i18n("Adding albums..."));
            }
        }
    } else if (act==GOTO_ARTIST_ACTION) {
        if (view.isOnlineItemWithArtist(item)) {
            browseOnlineArtist(view, item, act, () => logAndShowError(undefined, i18n("No entries found")));
        } else if (undefined!=item.artist_ids && item.artist_ids.length>1) {
            var choices = [];
            for (var i=0, len=item.artist_ids.length; i<len; ++i) {
                choices.push({title:item.artists[i], id:item.artist_ids[i]});
            }
            choose(ACTIONS[GOTO_ARTIST_ACTION].title, choices).then(choice => {
                if (undefined!=choice) {
                    view.fetchItems(browseReplaceCommandTerms(view, {command:["albums"], params:["artist_id:"+choice.id, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER]}), {cancache:false, id:"artist_id:"+choice.id, title:choice.title, stdItem:STD_ITEM_ARTIST});
                }
            });
        } else {
            let artist_id = item.artist_id;
            // artist_id may be undefined if current track list is created from cliking on album entry in queue
            // or now-playing. If so, then get artist_id from command.
            if (undefined==artist_id && view.command.params.length>0) {
                artist_id = getParamVal(view.command, "artist_id", artist_id);
            }
            view.fetchItems(browseReplaceCommandTerms(view, {command:["albums"], params:["artist_id:"+artist_id, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER]}), {cancache:false, id:"artist_id:"+item.artist_id, title:item.id.startsWith("album_id:") ? item.subtitle : item.artist, stdItem:STD_ITEM_ARTIST});
        }
    } else if (act==GOTO_ALBUM_ACTION && view.isOnlineItemWithArtist(item)) {
        browseOnlineArtist(view, item, act, () => logAndShowError(undefined, i18n("No entries found")));
    } else if (act==GOTO_ALBUM_ACTION) {
        view.fetchItems({command:["tracks"], params:["album_id:"+item.album_id, trackTags(true), SORT_KEY+"tracknum"]}, {cancache:false, id:"album_id:"+item.album_id, title:item.album, stdItem:STD_ITEM_ALBUM});
    } else if (ADD_TO_PLAYLIST_ACTION==act) {
        if (view.current && STD_ITEM_MIX==view.current.stdItem && !item.id.startsWith("track_id:")) {
            bus.$emit('dlg.open', 'addtoplaylist', view.items);
        } else {
            bus.$emit('dlg.open', 'addtoplaylist', [item], [browseBuildCommand(view, item)]);
        }
    } else if (REMOVE_DUPES_ACTION==act) {
        confirm(i18n("Remove duplicate tracks?")+addNote(i18n("This will remove tracks with the same artist and title.")), i18n('Remove')).then(res => {
            if (res) {
                if (view.items[0].id.startsWith("playlist_id:")) { // Showing playlists, so need to get track list...
                    lmsList("", ["playlists", "tracks"], [item.id, PLAYLIST_TRACK_TAGS]).then(({data}) => {
                        var resp = parseBrowseResp(data, item, view.options);
                        if (resp.items.length>0) {
                            removeDuplicates(item.id, resp.items);
                        } else {
                            bus.$emit('showMessage', i18n('Playlist has no tracks'));
                        }
                    });
                } else {
                    removeDuplicates(item.id, view.items);
                }
            }
        });
    } else if (PLAYLIST_SORT_ACTION==act) {
        if (view.items.length>=1) {
            sortPlaylist(view, undefined, ACTIONS[act].title, ["material-skin", "sort-playlist", item.id]);
        }
    } else if (BR_COPY_ACTION==act) {
        bus.$emit('queueGetSelectedUrls', index, originalId(item.id));
    } else if (SHOW_IMAGE_ACTION==act) {
        let images = [];
        let idx = 0;
        let allowShuffle = -1;
        let allowPlayAction = -1;
        let allowOtherActions = -1;
        let items = [];
        for (let i=0, loop=view.items, len=loop.length; i<len; ++i) {
            let itm = loop[i];
            if (itm.image) {
                items.push(itm);
            } else if (itm.items) { // Search results!
               for (let j=0, jloop=itm.items, jlen=jloop.length; j<jlen; ++j) {
                    let itm = jloop[j];
                    if (itm.image) {
                        items.push(itm);
                    }
                }
            }
        }
        for (let i=0, len=items.length; i<len; ++i) {
            let itm = items[i];
            if (itm.id==item.id) {
                idx = images.length;
            }
            let isStdItem = itm.stdItem==STD_ITEM_ALBUM || itm.stdItem==STD_ITEM_ARTIST || itm.stdItem==STD_ITEM_WORK || itm.stdItem==STD_ITEM_WORK_COMPOSER;
            let playAction = !queryParams.party && !LMS_KIOSK_MODE && (isStdItem || (undefined!=itm.menu && itm.menu[0]==PLAY_ACTION));
            let otherAction = playAction && (isStdItem || (undefined!=itm.menu && itm.menu.length>1 && itm.menu[1]==INSERT_ACTION));
            let image = {url:itm.image + (itm.image.startsWith("material/playlists/") ? "&full=1" : ""),
                         title:itm.title+(undefined==itm.subtitle ? "" : (SEPARATOR+itm.subtitle)),
                         index:playAction ? i : undefined
                         };
            images.push(image);
            if (allowPlayAction!=0) {
                allowPlayAction = playAction ? 1 : 0;
            }
            if (allowOtherActions!=0) {
                allowOtherActions = otherAction ? 1 : 0;
            }
            if (allowOtherActions==1 && allowShuffle!=0 && lmsOptions.playShuffle && !queryParams.party && (!LMS_KIOSK_MODE || !HIDE_FOR_KIOSK.has(PLAY_SHUFFLE_ACTION))) {
                allowShuffle = undefined!=itm && undefined!=itm.stdItem && (itm.stdItem==STD_ITEM_ARTIST || itm.stdItem==STD_ITEM_ALBUM || itm.stdItem==STD_ITEM_PLAYLIST || itm.stdItem==STD_ITEM_WORK) ? 1 : 0
            }
        }
        bus.$emit('dlg.open', 'gallery', images, idx, false, undefined, allowShuffle==1 && allowOtherActions==1 ? 3 : (allowPlayAction==1 ? (allowOtherActions==1 ? 2 : 1) : 0) );
    } else if (SCROLL_TO_ACTION==act) {
        var choices = [];
        for (var i=0, loop=view.items, len=loop.length; i<len; ++i) {
            if (loop[i].header) {
                if (undefined==loop[i].jump) {
                    loop[i].jump = i;
                }
                choices.push(loop[i]);
            }
        }
        choose(ACTIONS[act].title, choices).then(choice => {
            if (undefined!=choice) {
                view.jumpTo(choice.jump);
            }
        });
    } else if (ALL_RELEASES_ACTION==act) {
        let clone = JSON.parse(JSON.stringify(view.current));
        clone.noReleaseGrouping = true;
        clone.isListItemInMenu = true;
        clone.title=clone.title+SEPARATOR+ACTIONS[act].title;
        browseClick(view, clone);
    } else if (ALL_TRACKS_ACTION==act) {
        // This 'All tracks' action is *only* activate when using context menu of a release-type header
        for (let a=0, loop=view.currentActions, len=loop.length; a<len; ++a) {
            if (loop[a].stdItem==STD_ITEM_ALL_TRACKS) {
                let cmd = JSON.parse(JSON.stringify(loop[a].do));
                if (item.header) {
                    let rt = item.id.split(':')[1];
                    if (rt=="COMPILATION") {
                        cmd.params.push("material_skin_filter_comp:1");
                    } else {
                        cmd.params.push("release_type:"+rt);
                        cmd.params.push("material_skin_filter_comp:0");
                    }
                }
                view.fetchItems(browseReplaceCommandTerms(view, cmd, item),
                        {cancache:false, id:"currentaction:"+view.current.id+":"+item.id,
                         title:ACTIONS[act].title+SEPARATOR+item.title,
                         subtitle:view.current.title,
                         image:this.currentImage, stdItem:STD_ITEM_ALL_TRACKS});
                return;
            }
        }
    } else if (COPY_DETAILS_ACTION==act) {
        copyTextToClipboard(stripTags(item.title)+(item.subtitle ? " "+stripTags(item.subtitle) : ""), true);
    } else if (NEW_RANDOM_MIX_ACTION==act) {
        bus.$emit('dlg.open', 'rndmix', undefined, false);
    } else if (item.stdItem==STD_ITEM_RANDOM_MIX) {
        // Use random mix dialog code to play mix
        bus.$emit('dlg.open', 'rndmix', item.title, false, true);
    } else if (RELOAD_ACTION==act) {
        // Not sure this is really a 'menu item action'??? But Blix mix reload is activated this way...
        view.refreshList(false);
        bus.$emit('showMessage', i18n('Reloading'));
    } else {
        // A plugin item that just lists the tracks of a library album, and shows the multi-disc or works icon? Act on
        // Material's own album item instead, so that the user is asked which disc or work to use.
        let browseAlbumId = undefined;
        if (undefined==item.stdItem && undefined==item.multi && ("album-multi"==item.overlay || "group-multi"==item.overlay) &&
            SECTION_FAVORITES!=(item.ihe ? item.section : view.current ? view.current.section : undefined) &&
            (PLAY_ACTION==act || ADD_ACTION==act || INSERT_ACTION==act || PLAY_SHUFFLE_ACTION==act) &&
            undefined!=(browseAlbumId=browseLibraryAlbumId(item))) {
            browseFetchLibraryAlbum(view, browseAlbumId, album => {
                // Not found? Use the item's own action - without the overlay, so that it is not looked up again.
                browseItemAction(view, act, undefined==album ? Object.assign({}, item, {overlay:undefined}) : album,
                                 index, event, slimBrowseBaseActions);
            });
            return;
        }

        // If we are acting on a multi-disc album, prompt which disc we should act on
        if (item.multi && (view.isTop || !view.current.id.startsWith("album_id:")) && (PLAY_ACTION==act || ADD_ACTION==act || INSERT_ACTION==act || PLAY_SHUFFLE_ACTION==act)) {
            var command = browseBuildCommand(view, item);
            view.clearSelection();
            lmsList(view.playerId(), command.command, command.params, 0, LMS_BATCH_SIZE, false, view.nextReqId()).then(({data}) => {
                view.options.neverColapseDiscs = true;
                var resp = parseBrowseResp(data, item, view.options);
                view.options.neverColapseDiscs = undefined;
                if (resp.items.length<=0) {
                    return;
                }
                var discs = [{title:i18n('All tracks'), subtitle:resp.plainsubtitle ? resp.plainsubtitle : resp.subtitle, id:"ALL_DISCS"}];
                for (var i=0, loop=resp.items, len=loop.length; i<len; ++i) {
                    if (loop[i].header) {
                        discs.push(loop[i]);
                    }
                }
                choose(ACTIONS[act].title, discs, undefined, true).then(choice => {
                    if (undefined!=choice) {
                        if (choice.id==discs[0].id) {
                            if (lmsOptions.playShuffle && (PLAY_ACTION==act || PLAY_SHUFFLE_ACTION==act)) {
                                lmsCommand(view.playerId(), ['playlist', 'shuffle', PLAY_ACTION==act ? 0 : 1]).then(({data}) => {
                                    browsePerformAction(view, item, PLAY_ACTION);
                                });
                            } else {
                                browsePerformAction(view, item, act);
                            }
                            return;
                        }
                        var tracks = [];
                        for (var i=0, loop=resp.items, len=loop.length; i<len; ++i) {
                            if (loop[i].header && loop[i].allItems && loop[i].id==choice.id) {
                                tracks = loop[i].allItems;
                                break;
                            } else if (!loop[i].header && (undefined==choice.id || loop[i].filter==choice.id)) {
                                if (INSERT_ACTION==act) {
                                    tracks.unshift(loop[i]);
                                } else {
                                    tracks.push(loop[i]);
                                }
                            }
                        }
                        if (tracks.length>0) {
                            browseDoList(view, tracks, act);
                            bus.$emit('showMessage', i18n("Adding tracks..."));
                        }
                    }
                });
            });
            return;
        }

        if (lmsOptions.playShuffle && (PLAY_ACTION==act || PLAY_SHUFFLE_ACTION==act)) {
            lmsCommand(view.playerId(), ['playlist', 'shuffle', PLAY_ACTION==act ? 0 : 1]).then(({data}) => {
                browsePerformAction(view, item, PLAY_ACTION, slimBrowseBaseActions);
            });
        } else {
            browsePerformAction(view, item, act, slimBrowseBaseActions);
        }
    }
}

// Play the plugin's list that an item is in, starting at this item. The list can be longer than what is shown here.
function browsePlayListFromItem(view, item, slimBrowseBaseActions) {
    let command = browseBuildFullCommand(view, item, PLAY_ACTION, slimBrowseBaseActions).command;
    let id = command.findIndex(p => (""+p).startsWith("item_id:"));
    if (id<0) {
        bus.$emit('showError', undefined, i18n("Don't know how to handle this!"));
        return;
    }
    // Given just touchToPlay, LMS itself splits item_id into list and position - but only if the player is set to play
    // the other songs as well. So do this here, and prevent LMS from doing it by touchToPlaySingle.
    let pos = command[id].lastIndexOf(".");
    command.push("touchToPlay:1", "touchToPlaySingle:1", "playIndex:"+command[id].substring(pos+1));
    command[id] = command[id].substring(0, pos);
    lmsCommand(view.playerId(), command).then(({data}) => {
        logJsonMessage("RESP", data);
        bus.$emit('refreshStatus');
        browseSwitchToNowPlaying(view);
    }).catch(err => {
        logAndShowError(err, undefined, command);
    });
}

function browsePerformAction(view, item, act, slimBrowseBaseActions) {
    var command = browseBuildFullCommand(view, item, act, slimBrowseBaseActions);
    if (command.command.length===0) {
        bus.$emit('showError', undefined, i18n("Don't know how to handle this!"));
        return;
    }
    lmsCommand(view.playerId(), command.command).then(({data}) => {
        logJsonMessage("RESP", data);
        bus.$emit('refreshStatus');
        view.clearSelection();
        if (!view.$store.state.desktopLayout || !view.$store.state.showQueue) {
            if (act===PLAY_ACTION) {
                browseSwitchToNowPlaying(view);
            } else if (act===ADD_ACTION) {
                bus.$emit('showMessage', i18n("Appended '%1' to the play queue", undefined==item.title ? view.headerTitle : item.title));
            } else if (act===INSERT_ACTION) {
                bus.$emit('showMessage', i18n("Inserted '%1' into the play queue", undefined==item.title ? view.headerTitle : item.title));
            }
        }
    }).catch(err => {
        logAndShowError(err, undefined, command.command);
    });
}

function browseSwitchToNowPlaying(view) {
    if (!view.$store.state.desktopLayout && MBAR_NONE==view.$store.state.mobileBar) {
        view.$store.commit('setPage', 'now-playing');
    }
}

function browseItemMenu(view, item, index, event) {
    if (view.menu.show && view.menu.item && item.id==view.menu.item.id) {
        view.menu.show=false;
        return;
    }
    if (!item.menu) {
        if (undefined!=item.stdItem) {
            // Get menu items - if view is an album or track from search then we have a different menu
            let itm = STD_ITEMS[item.stdItem];
            let menu = undefined!=itm.searchMenu && view.current && (view.current.libsearch || view.current.allItems)
                    ? itm.searchMenu
                    : undefined!=itm.maxBeforeLarge && view.listSize>itm.maxBeforeLarge
                        ? itm.largeListMenu
                        : itm.menu;
            for (let m=0, len=menu.length; m<len; ++m) {
                if (menu[m]==PIN_ACTION && view.options.pinned.has(item.id)) {
                    menu[m]=UNPIN_ACTION;
                    break;
                }
                if (menu[m]==UNPIN_ACTION && !view.options.pinned.has(item.id)) {
                    menu[m]=PIN_ACTION;
                    break;
                }
            }
            showMenu(view, {show:true, item:item, x:event.clientX, y:event.clientY, index:index,
                            itemMenu:menu});
        } else if (TOP_MYMUSIC_ID==item.id) {
            browseSelectVLib(view);
        }
        return;
    }
    if (1==item.menu.length && MORE_ACTION==item.menu[0] && SECTION_PODCASTS!=item.section) {
        if (item.moremenu) {
            showMenu(view, {show:true, item:item, x:event.clientX, y:event.clientY, index:index});
        } else {
            var command = browseBuildFullCommand(view, item, item.menu[0]);
            lmsList(view.playerId(), command.command, command.params, 0, 100, false).then(({data}) => {
                var resp = parseBrowseResp(data, item, view.options);
                if (resp.items.length>0) {
                    item.moremenu = resp.items;
                    showMenu(view, {show:true, item:item, x:event.clientX, y:event.clientY, index:index});
                } else {
                    logAndShowError(undefined, i18n("No entries found"), command.command);
                }
            });
        }
    } else {
        showMenu(view, {show:true, item:item, itemMenu:view.isOnlineItemWithArtist(item) ? browseAddGotoArtist(item, view.current) : item.menu, x:event.clientX, y:event.clientY, index:index});
    }
}

function browseHeaderAction(view, act, event, ignoreOpenMenus) {
    if (view.$store.state.visibleMenus.size>0 && !ignoreOpenMenus) {
        return;
    }
    let item = undefined!=view.current && view.current.stdItem==STD_ITEM_MAI ? view.history[view.history.length-1].current : view.current;
    if (USE_LIST_ACTION==act) {
        view.changeLayout(false);
    } else if (USE_GRID_ACTION==act || USE_ALT_GRID_ACTION==act) {
        view.changeLayout(true);
    } else if (ALBUM_SORTS_ACTION==act || TRACK_SORTS_ACTION==act) {
        var currentSort=ALBUM_SORTS_ACTION==act ? getAlbumSort(view.command, view.inGenre, undefined!=item ? item : undefined) : getTrackSort(item.stdItem);
        var menuItems=[];
        var sorts=ALBUM_SORTS_ACTION==act ? B_ALBUM_SORTS : B_TRACK_SORTS;
        var allowNew = ALBUM_SORTS_ACTION!=act || (view.current && view.current.id.startsWith("artist_id:"));
        for (var i=0,len=sorts.length; i<len; ++i) {
            if (allowNew || "new"!=sorts[i].key) {
                menuItems.push({key:sorts[i].key, title:sorts[i].label, selected:currentSort.by==sorts[i].key});
            }
        }
        menuItems.push({title:i18n("Descending"), checked:currentSort.rev});
        choose(ACTIONS[act].title, menuItems).then(sort => {
            if (undefined!=sort) {
                if (undefined==sort.key) {
                    var reverseSort = !currentSort.rev;
                    var revKey = MSK_REV_SORT_OPT.split('.')[0];
                    var revPos = -1;
                    for (var i=0, len=view.command.params.length; i<len; ++i) {
                        if (view.command.params[i].startsWith(SORT_KEY) || (ALBUM_SORTS_ACTION!=act && view.command.params[i].startsWith(MSK_SORT_KEY))) {
                            sort = view.command.params[i].split(':')[1];
                        } else if (view.command.params[i].startsWith(revKey)) {
                            revPos = i;
                        }
                    }
                    if (revPos>=0) {
                        view.command.params.splice(revPos, 1);
                    }
                    if (reverseSort) {
                        view.command.params.push(MSK_REV_SORT_OPT);
                    }
                    if (ALBUM_SORTS_ACTION==act) {
                        setAlbumSort(view.command, view.inGenre, sort, reverseSort, undefined!=item ? item : undefined);
                    } else {
                        let stdItem = view.current.stdItem ? view.current.stdItem : view.current.altStdItem;
                        setTrackSort(getTrackSort(stdItem).by, reverseSort, stdItem);
                    }
                    view.refreshList(false);
                } else if (!sort.selected) {
                    for (var i=0, len=view.command.params.length; i<len; ++i) {
                        if (view.command.params[i].startsWith(SORT_KEY) || (ALBUM_SORTS_ACTION!=act && view.command.params[i].startsWith(MSK_SORT_KEY))) {
                            view.command.params[i]=(ALBUM_SORTS_ACTION==act || LMS_TRACK_SORTS.has(sort.key) ? SORT_KEY : MSK_SORT_KEY)+sort.key;
                            break;
                        }
                    }
                    if (ALBUM_SORTS_ACTION==act) {
                        setAlbumSort(view.command, view.inGenre, sort.key, currentSort.rev, undefined!=item ? item : undefined);
                    } else {
                        setTrackSort(sort.key, currentSort.rev, view.current.stdItem ? view.current.stdItem : view.current.altStdItem);
                    }
                    view.refreshList(false);
                }
            }
        });
    } else if (VLIB_ACTION==act) {
        storeClickOrTouchPos(event);
        browseSelectVLib(view);
    } else if (undefined!=item.allid && (ADD_ACTION==act || PLAY_ACTION==act)) {
        view.itemAction(act, {swapid:item.allid, id:view.items[0].id, title:item.title,
                              goAction:view.items[0].goAction, params:view.items[0].params, section:view.items[0].section});
    } else if (ADD_TO_PLAYLIST_ACTION==act) {
        bus.$emit('dlg.open', 'addtoplaylist', view.items);
    } else if (RELOAD_ACTION==act) {
        view.refreshList(false);
        bus.$emit('showMessage', i18n('Reloading'));
    } else if (ADV_SEARCH_ACTION==act) {
        bus.$emit('dlg.open', 'advancedsearch', false, view.$store.state.library ? view.$store.state.library : LMS_DEFAULT_LIBRARY);
    } else if (SAVE_VLIB_ACTION==act) {
        promptForText(ACTIONS[SAVE_VLIB_ACTION].title, undefined, undefined, i18n("Save")).then(resp => {
            if (resp.ok && resp.value && resp.value.length>0) {
                var command = JSON.parse(JSON.stringify(view.command.command));
                command.push("savelib:"+resp.value);
                lmsCommand("", command).then(({data}) => {
                    bus.$emit('showMessage', i18n("Saved virtual library."));
                }).catch(err => {
                    bus.$emit('showError', undefined, i18n("Failed to save virtual library!"));
                    logError(err);
                });
            }
        });
    } else if (SEARCH_LIST_ACTION==act) {
        view.searchActive = 2;
    } else {
        // If we are adding/playing/inserting from an artist's list of albums, check if we are using reverse sort
        // if we are then we need to add each album in the list one by one...'
        if ((PLAY_ACTION==act || ADD_ACTION==act) && STD_ITEM_ARTIST==item.stdItem) {
            for (var i=0, loop=view.command.params, len=loop.length; i<len; ++i) {
                if (loop[i]==MSK_REV_SORT_OPT) {
                    view.itemAction(PLAY_ACTION==act ? PLAY_ALL_ACTION : ADD_ALL_ACTION, item);
                    return;
                }
            }
        }
        view.itemAction(act, item);
    }
}

function browseFetchHome(view, prev) {
    view.getHomeExtra();
    view.$nextTick(function () {
        view.setBgndCover();
        view.filterJumplist();
        view.layoutGrid(true);
        setScrollTop(view, prev.pos>0 ? prev.pos : 0);
    });
}

function browseGoHome(view, refresh) {
    view.searchActive = 0;
    if (view.history.length==0) {
        return;
    }
    if (view.fetchingItem!=undefined) {
        view.nextReqId();
        view.fetchingItem = undefined;
        window.pageZoomClick = undefined;
    }
    view.next = undefined;
    view.selection = new Set();
    var prev = view.history[0];
    view.jumplist = [];
    view.filteredJumplist = [];
    view.history=[];
    view.current = null;
    view.currentLibId = null;
    view.pinnedItemLibName = undefined;
    view.headerTitle = null;
    view.headerSubTitle=null;
    view.historyExtra = undefined;
    view.baseActions=[];
    view.currentBaseActions=[];
    view.currentItemImage=undefined;
    view.tbarActions=[];
    view.isTop = true;
    view.grid = {allowed:true, use:view.$store.state.gridPerView ? isSetToUseGrid(GRID_TOP) : view.grid.use, numColumns:0, ih:GRID_MIN_HEIGHT, rows:[], few:false, haveSubtitle:true, multiSize:false, type:GRID_STANDARD};
    view.items = view.$store.state.detailedHomeItems.length>0 && view.grid.use ? view.topExtra.concat(view.top) : view.top;
    view.currentActions=[{action:VLIB_ACTION}, {action:(view.grid.use ? USE_LIST_ACTION : view.$store.state.detailedHomeItems.length>0 ? USE_ALT_GRID_ACTION : USE_GRID_ACTION)}];
    view.hoverBtns = !IS_MOBILE;
    view.command = undefined;
    view.subtitleClickable = false;
    view.inGenre = undefined;
    view.canDrop = true;
    view.itemCustomActions = [];

    if (undefined!=view.homeTimeout) {
        clearTimeout(view.homeTimeout);
        view.homeTimeout = null;
    }

    if (undefined==refresh || refresh) {
        browseFetchHome(view, prev);
    } else {
        // If called does not want us to refresh home, then we do this after 0.75s incase
        // call that was to fill view fails.
        view.homeTimeout = setTimeout(function() {
            if (view.history.length==0) {
                browseFetchHome(view, prev);
            }
        }, 750);
    }
}

function browseGoBack(view, refresh) {
    if (view.fetchingItem!=undefined) {
        view.nextReqId();
        view.fetchingItem = undefined;
        window.pageZoomClick = undefined;
        return;
    }
    let searchWasActive = view.searchActive;
    // 0 = not active
    // 1 = library search
    // 2 = search within list
    if (2==view.searchActive) {
        view.searchActive = 0;
        return;
    } else if (view.searchActive) {
        view.searchActive = 0;
    }
    if (undefined!=window.mskBackFrom) {
        let list = browseSnapshot(view);
        list.searchActive = searchWasActive;
        forwardLists[window.mskBackFrom] = {history:view.history.slice(), list:list};
    }
    if (view.prevPage) {
        var nextPage = ""+view.prevPage;
        if (view.$store.state.desktopLayout) {
            if (NP_INFO==nextPage || NP_EXPANDED==nextPage) {
                if (NP_INFO==nextPage) {
                    bus.$emit('info');
                } else {
                    bus.$emit('expandNowPlaying', true);
                }
            }
        } else {
            view.$nextTick(function () { view.$nextTick(function () { view.$store.commit('setPage', NP_INFO==nextPage || NP_EXPANDED==nextPage ? 'now-playing' : nextPage); }); });
        }
    }
    let next = undefined==view.current ? undefined : {id:view.current.id, pos:view.scrollElement.scrollTop};
    if (view.history.length<2) {
        browseGoHome(view);
        view.next = next;
        return;
    }
    view.next = next;
    let prev = view.history.pop();
    browseRestore(view, prev, searchWasActive);
    if (refresh || prev.needsRefresh) {
        view.refreshList();
    } else {
        browseRestoreScroll(view, prev);
    }
}

// Upon the browser's forward button
function browseGoForward(view, pos) {
    let forward = forwardLists[pos];
    delete forwardLists[pos];
    let history = forward.history.slice();
    let parent = history[history.length-1];
    if (view.history.length==history.length-1 && view.current==parent.current) {
        // The list that we leave might have changed since
        parent = browseSnapshot(view);
        parent.needsRefresh = undefined!=view.fetchingItem;
        history = view.history.concat(parent);
    }
    if (undefined!=view.fetchingItem) {
        view.nextReqId();
        view.fetchingItem = undefined;
    }
    if (view.$store.state.desktopLayout) {
        bus.$emit('npclose');
    } else {
        view.$store.commit('setPage', 'browse');
    }
    view.history = history;
    view.isTop = false;
    browseRestore(view, forward.list, false);
    browseRestoreScroll(view, forward.list);
}

function browseRestore(view, prev, searchWasActive) {
    view.selection = new Set();
    view.items = prev.items;
    view.listSize = prev.listSize;
    view.allTracksItem = prev.allTracksItem;
    view.jumplist = prev.jumplist;
    view.numHeaders = prev.numHeaders;
    view.filteredJumplist = [];
    let gridWillBeActive = view.grid.allowed && view.grid.use ? true : false;
    let gridWasActive = prev.grid.allowed && prev.grid.use ? true : false;
    let use = view.grid.use;
    view.grid = prev.grid;
    if (!view.$store.state.gridPerView) {
        view.grid.use = use;
    }
    view.hoverBtns = prev.hoverBtns;
    view.baseActions = prev.baseActions;
    view.current = prev.current;
    view.currentBaseActions = prev.currentBaseActions;
    view.currentItemImage = prev.currentItemImage;
    view.currentActions = prev.currentActions;
    view.currentLibId = prev.currentLibId;
    view.pinnedItemLibName = prev.pinnedItemLibName;
    view.headerTitle = prev.headerTitle;
    view.headerSubTitle = prev.headerSubTitle;
    view.historyExtra = prev.historyExtra;
    view.detailedSubInfo = prev.detailedSubInfo;
    view.detailedSubExtra = prev.detailedSubExtra;
    view.extraInfo = prev.extraInfo;
    view.tbarActions = prev.tbarActions;
    view.command = prev.command;
    view.subtitleClickable = prev.subtitleClickable;
    view.prevPage = prev.prevPage;
    view.allItems = prev.allItems;
    view.inGenre = prev.inGenre;
    view.searchActive = 1==prev.searchActive && !searchWasActive ? prev.searchActive : 0;
    view.canDrop = prev.canDrop;
    view.itemCustomActions = prev.itemCustomActions;
    if (!view.$store.state.gridPerView && gridWasActive!=gridWillBeActive) {
        view.setLayoutAction();
    }
}

function browseRestoreScroll(view, prev) {
    view.$nextTick(function () {
        view.setBgndCover();
        view.filterJumplist();
        view.layoutGrid(true);
        setScrollTop(view, prev.pos>0 ? prev.pos : 0);
    });
}

// Same place as in the menu of a library album: the first entry after those to play
function browseAddGotoArtist(item, current) {
    let pos = item.menu.indexOf(DIVIDER);
    let inAlbum = current && STD_ITEM_ONLINE_ALBUM==current.stdItem;
    let actions = item.saveableTrack && !inAlbum ? [GOTO_ARTIST_ACTION, GOTO_ALBUM_ACTION] : [GOTO_ARTIST_ACTION];
    return pos<0 ? item.menu.concat([DIVIDER], actions)
                 : item.menu.slice(0, pos+1).concat(actions, item.menu.slice(pos+1));
}

// An album or track of a service doesn't say how to get to its artist, but its details (what 'More' shows) have an
// entry for each. Likewise for the album of a track. Without an action the user can choose from what is in the subtitle.
function browseOnlineArtist(view, item, act, notFound) {
    if (view.fetchingItem!=undefined) {
        return;
    }
    let command = browseBuildCommand(view, item, ACTIONS[MORE_ACTION].cmd);
    if (command.command.length<1) {
        notFound();
        return;
    }
    browseOnlineDetails(view, item, command, act, (choice, baseActions) => browseOpenArtistEntry(view, item, choice, baseActions), notFound);
}

const ONLINE_TRACK_TIMEOUT = 5000; // ms. TIDAL and Deezer never answer if they don't have the track's metadata cached

// Likewise for a track that is playing, or in the queue. 'track' is from onlineTrack(), 'libId' as for show_online()
function browseOnlineTrack(view, track, act, name, page, libId) {
    if (view.$store.state.desktopLayout && 'now-playing'==page && view.nowPlayingExpanded) {
        page = NP_EXPANDED;
    }
    let [service, id] = track.split(":");
    let item = {id:"online_track:"+track, title:name, subtitle:name, saveableTrack:true};
    browseOnlineDetails(view, item, {command:[service+"_info", "items"], params:["menu:1", "type:track", "id:"+id]}, act, (choice, baseActions) => {
        view.clearSelection();
        if (!view.$store.state.desktopLayout) {
            view.$store.commit('setPage', 'browse');
        }
        if ('browse'!=page) { // A link in a list, e.g. of a saved playlist, opens on top of that
            browseGoHome(view, false);
        }
        browseOpenArtistEntry(view, item, choice, baseActions, page);
    }, () => {
        if (undefined==libId) {
            logAndShowError(undefined, i18n("No entries found"));
        } else if (GOTO_ALBUM_ACTION==act) {
            browseGoToItem(view, ["tracks"], ["album_id:"+libId, trackTags(true), SORT_KEY+"tracknum"], name, page, 'browse'!=page);
        } else {
            browseGoToItem(view, ["albums"], ["artist_id:"+libId, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER], name, page, 'browse'!=page);
        }
    }, ONLINE_TRACK_TIMEOUT);
}

function browseOnlineDetails(view, item, command, act, open, notFound, timeout) {
    view.fetchingItem = item.id;
    let reqId = view.nextReqId();
    let request = undefined==timeout
        ? lmsList(view.playerId(), command.command, command.params, 0, LMS_BATCH_SIZE, false, reqId)
        : lmsCommand(view.playerId(), command.command.concat([0, LMS_BATCH_SIZE], command.params), reqId, timeout);
    request.then(({data}) => {
        if (!view.isCurrentReq(data)) {
            return;
        }
        view.fetchingItem = undefined;
        let resp = parseBrowseResp(data, item, view.options);
        let entries = resp.items.concat(resp.actionItems || []);
        let artists = GOTO_ALBUM_ACTION==act ? [] : browseArtistEntries(entries, item.subtitle);
        let albums = GOTO_ARTIST_ACTION==act || !item.saveableTrack ? [] : browseAlbumEntries(entries, GOTO_ALBUM_ACTION==act ? undefined : item.subtitle);
        let choices = artists.concat(albums);
        if (choices.length<1) {
            notFound();
        } else if (choices.length<2) {
            open(choices[0], resp.baseActions);
        } else {
            choose(albums.length>0 ? i18n("Go to") : ACTIONS[GOTO_ARTIST_ACTION].title, choices).then(choice => {
                if (undefined!=choice) {
                    open(choice, resp.baseActions);
                }
            });
        }
    }).catch(err => {
        if (view.reqId!=reqId) {
            return;
        }
        view.fetchingItem = undefined;
        if ('ECONNABORTED'==err.code) { // Timeout
            notFound();
        } else {
            logAndShowError(err, undefined, command.command, command.params);
        }
    });
}

// Entries are named e.g. "Artist: NAME", but translated. So look for the names that are in the item's subtitle,
// which is e.g. "NAME, OTHER NAME (1975)", or "NAME, OTHER NAME - ALBUM"
function browseArtistEntries(entries, subtitle) {
    let names = (", " + subtitle.replace(/ \(\d{4}\)$/, "").replaceAll(" - ", ", ") + ", ").toLowerCase(); // The library might have another case
    return browseNamedEntries(entries.filter(e => !browseIsAlbumEntry(e)), name => names.includes(", " + name.replaceAll(" - ", ", ").toLowerCase() + ", "))
               .map(e => Object.assign(e, {stdItem:STD_ITEM_ONLINE_ARTIST, svg:ACTIONS[GOTO_ARTIST_ACTION].svg}));
}

// Some services show "NAME - ALBUM" for a track, e.g. Qobuz, others just the name. Any album is fine without a subtitle.
function browseAlbumEntries(entries, subtitle) {
    let names = subtitle + " - ";
    return browseNamedEntries(entries.filter(browseIsAlbumEntry), name => undefined==subtitle || names.includes(" - " + name + " - "))
               .map(e => Object.assign(e, {stdItem:STD_ITEM_ONLINE_ALBUM, svg:ACTIONS[GOTO_ALBUM_ACTION].svg, icon:ACTIONS[GOTO_ALBUM_ACTION].icon}));
}

// A service can open an album by type and id, or by a link such as tidal:album:123.
function browseIsAlbumEntry(entry) {
    let params = entry.actions && entry.actions.go && entry.actions.go.params;
    return STD_ITEM_ONLINE_ALBUM==entry.stdItem ||
           (undefined!=params && ("album"==params.type || /^\w+:album:[\w-]+$/.test(params.link)));
}

function browseNamedEntries(entries, isWanted) {
    let found = [];
    for (let i=0, len=entries.length; i<len; ++i) {
        let match = "text"==entries[i].type ? undefined : /^[^:]+:\s*(.+)$/.exec(entries[i].title);
        if (match && isWanted(match[1]) && !found.some(f => f.title==match[1])) {
            found.push({title:match[1], id:entries[i].id, entry:entries[i]});
        }
    }
    return found;
}

function browseOpenArtistEntry(view, item, choice, baseActions, prevPage) {
    let image = choice.entry.image || (STD_ITEM_ONLINE_ALBUM==choice.stdItem ? item.image : undefined); // A track has the cover of its album
    view.fetchItems(browseBuildCommand(view, choice.entry, "go", undefined, undefined, baseActions),
                    {cancache:false, id:choice.id, title:choice.title, stdItem:choice.stdItem, image:image}, prevPage);
}

function browseBuildCommand(view, item, commandName, doReplacements, allowLibId, slimBrowseBaseActions) {
    var cmd = {command: [], params: [] };

    if (undefined===item || null===item) {
        console.error("Null item passed to buildCommand????");
        return cmd;
    }

    if (undefined==commandName) {
        cmd = buildStdItemCommand(item, view.command);
    }

    if (cmd.command.length<1) { // Build SlimBrowse command
        // Ignore Albums, and Playlists, in Favourites - handled better outside...
        if (undefined!=item.id && !item.id.startsWith("item_id:") && undefined!=item.stdItem && (SECTION_FAVORITES==item.section || item.fromFav) && undefined!=commandName) {
            return cmd;
        }

        if (undefined==commandName || item.mskOnlyGoAction) {
            commandName = "go";
        }
        var baseActions = undefined!=item.iheHdr && undefined!=view.topExtra[item.iheHdr].baseActions
            ? view.topExtra[item.iheHdr].baseActions
            : slimBrowseBaseActions ? slimBrowseBaseActions : view.current == item ? view.currentBaseActions : view.baseActions;
        var command = item.actions && item.actions[commandName]
                    ? item.actions[commandName]
                    : "go" == commandName && item.actions && item.actions["do"]
                        ? item.actions["do"]
                        : baseActions
                            ? baseActions[commandName]
                                ? baseActions[commandName]
                                : "go" == commandName && baseActions["do"]
                                    ? baseActions["do"]
                                    : undefined
                            : undefined;

        if (command) {
            cmd.command = [];
            if (command.cmd) {
                command.cmd.forEach(i => {
                    cmd.command.push(i);
                });
            }
            cmd.params = [];
            var addedKeys = new Set();
            [command.params, item.commonParams].forEach(p => {
                if (p) {
                    for (var key in p) {
                        if (p[key]!=undefined && p[key]!=null && (""+p[key]).length>0 && (allowLibId || "library_id"!=key)) {
                            cmd.params.push(key+":"+p[key]);
                            addedKeys.add(key);
                         }
                    }
                }
            });
            if (command.itemsParams && item[command.itemsParams]) {
                /*var isMore = "more" == commandName;*/
                for(var key in item[command.itemsParams]) {
                    if ((/* !isMore || */ ("touchToPlaySingle"!=key && "touchToPlay"!=key && (allowLibId || "library_id"!=key))) && !addedKeys.has(key)) {
                        let val = item[command.itemsParams][key];
                        if (val!=undefined && val!=null && (""+val).length>0) {
                            cmd.params.push(key+":"+item[command.itemsParams][key]);
                            addedKeys.add(key);
                        }
                    }
                }
            }
            // Check params used to initially build current list, and add any missing onlineServices
            // Releated to LMS issue https://github.com/LMS-Community/slimserver/issues/806
            if (undefined!=baseActions && undefined!=baseActions.parentParams) {
                for (let i=0, loop=baseActions.parentParams, len=loop.length; i<len; ++i) {
                    let key = loop[i].split(":")[0];
                    if (!addedKeys.has(key) && (allowLibId || "library_id"!=key)) {
                        cmd.params.push(loop[i]);
                        addedKeys.add(key);
                    }
                }
            }
        }

        // Convert local browse commands into their non-SlimBrowse equivalents, so that sort and tags can be applied

        if (cmd.command.length==2 && "browselibrary"==cmd.command[0] && "items"==cmd.command[1]) {
            var p=[];
            var c=[];
            var canReplace = true;
            var mode = undefined;
            var hasSort = false;
            var hasTags = false;
            var hasArtistId = false;
            var hasLibraryId = false;
            var hasNonArtistRole = false; // i.e. composer, conductor, etc.

            for (var i=0, params=cmd.params, len=params.length; i<len; ++i) {
                if (params[i].startsWith("mode:")) {
                    mode = params[i].split(":")[1];
                    if (mode.startsWith("myMusicArtists")) {
                        mode="artists";
                    } else if (mode.startsWith("myMusicAlbums") || mode=="randomalbums" || mode=="vaalbums" || mode=="recentlychanged" || mode=="albumsmyMusicAlbumsPopular") {
                        mode="albums";
                    } else if (mode=="years") {
                        p.push("hasAlbums:1");
                    } else if (mode.startsWith("myMusicWorks")) {
                        mode="works";
                    } else if (mode=="playlistFolder") {
                        mode="playlists";
                    } else if (mode!="artists" && mode!="albums" && mode!="genres" && mode!="tracks" && mode!="playlists" && mode!="works") {
                        canReplace = false;
                        break;
                    }
                    c.push(mode);
                } else if (!params[i].startsWith("menu:")) {
                    if (params[i].startsWith("tags:")) {
                        if (params[i].split(":")[1].indexOf('s')<0) {
                            i+='s';
                        }
                        p.push(params[i]);
                        hasTags = true;
                    } else {
                        p.push(params[i]);
                        if (params[i].startsWith(SORT_KEY)) {
                            hasSort = true;
                        } else if (params[i].startsWith("artist_id:")) {
                            hasArtistId = true;
                        } else if (params[i].startsWith("library_id:")) {
                            hasLibraryId = true;
                        } else if (params[i].startsWith("role_id:")) {
                            var role = params[i].split(':')[1].toLowerCase();
                            if ('albumartist'!=role && '5'!=role) {
                                hasNonArtistRole = true;
                            }
                        }
                    }
                }
            }

            if (canReplace && c.length==1 && mode) {
                if (mode=="tracks") {
                    if (!hasTags) {
                        // If view.current.id starts with "track_id:" then we are in a 'More' menu, therefore
                        // want cover id of tracks...
                        p.push(trackTags(undefined!=view.current && view.current.id.startsWith("track_id:")));
                    }
                    if (!hasSort) {
                        p.push(SORT_KEY+"tracknum");
                    }
                } else if (mode=="albums") {
                    if (!hasTags) {
                        p.push(hasArtistId ? ARTIST_ALBUM_TAGS_PLACEHOLDER : ALBUM_TAGS_PLACEHOLDER);
                    }
                    if (!hasSort) {
                        p.push(SORT_KEY+(hasArtistId ? ARTIST_ALBUM_SORT_PLACEHOLDER : ALBUM_SORT_PLACEHOLDER));
                    }
                } else if (mode=="playlists") {
                    if (!hasTags) {
                        p.push(PLAYLIST_TAGS_PLACEHOLDER);
                    }
                } else if (!hasTags) {
                    if (mode=="artists" || mode=="vaalbums") {
                        p.push(ARTIST_TAGS_PLACEHOLDER);
                        if (!hasLibraryId && !hasNonArtistRole) {
                            p.push('include_online_only_artists:1');
                        }
                    } else if (mode=="years" || mode=="genres") {
                        p.push("tags:s");
                    }
                }
                cmd = {command: c, params: p};
            }
        } else if (view.command && view.command.params && cmd.command[0]=="artistinfo" || cmd.command[0]=="albuminfo") {
            // artistinfo and albuminfo when called from 'More' pass down (e.g.) 'item_id:5' view seems to somtimes fail
            // (actually most times with epiphany) due to 'connectionID' changing?
            // See https://forums.lyrion.org/showthread.php?111749-quot-artistinfo-quot-JSONRPC-call-sometimes-fails
            // Passing artist_id and album_id should work-around view.
            var haveArtistId = false;
            var haveAlbumId = false;
            for (var i=0, len=cmd.params.length; i<len; ++i) {
                if (cmd.params[i].startsWith("artist_id:")) {
                    haveArtistId = true;
                } else if (cmd.params[i].startsWith("album_id:")) {
                    haveAlbumId = true;
                }
            }
            if (!haveArtistId || !haveAlbumId) {
                for (var i=0, len=view.command.params.length; i<len; ++i) {
                    if ( (!haveArtistId && view.command.params[i].startsWith("artist_id:")) ||
                         (!haveAlbumId && view.command.params[i].startsWith("album_id:")) ) {
                        cmd.params.push(view.command.params[i]);
                    }
                }
            }
        } else {
            cmd.params.push("tags:aAbcCKWdegGiJkKloPqrRStTuEyY4");
            cmd.params.push("features:hi");
        }
    }

    if (undefined==doReplacements || doReplacements) {
        cmd=browseReplaceCommandTerms(view, cmd, item);
    }
    return cmd;
}

function browseMyMusicMenu(view) {
    if (view.myMusic.length>0 && !view.myMusic[0].needsUpdating) {
        return;
    }
    view.fetchingItem = {id:TOP_ID_PREFIX};
    lmsCommand("", ["material-skin", "browsemodes"]).then(({data}) => {
        if (data && data.result) {
            logJsonMessage("RESP", data);
            // Get basic, configurable, browse modes...
            var resp = parseBrowseModes(view, data);
            view.myMusicAll = resp.items;
            view.myMusic = view.myMusicAll;
            view.myMusicArtist = resp.artist;
            view.myMusicRelease = resp.release;
            view.myMusicOther = resp.other;
            view.stdItems = resp.stdItems;

            if (resp.listWorks!=lmsOptions.listWorks) {
                lmsOptions.listWorks = resp.listWorks;
                setLocalStorageVal('listWorks', resp.listWorks);
            }
            // Now get standard menu, for extra (e.g. CustomBrowse) entries...
            if (!view.playerId()) { // No player, then can't get player specific items just yet
                view.processMyMusicMenu();
                view.myMusic[0].needsUpdating=true; // Still needs updating to get the rest of view...
                view.fetchingItem = undefined;
            } else {
                lmsList(view.playerId(), ["menu", "items"], ["direct:1"]).then(({data}) => {
                    if (data && data.result && data.result.item_loop) {
                        for (var idx=0, loop=data.result.item_loop, loopLen=loop.length; idx<loopLen; ++idx) {
                            var c = loop[idx];
                            if (c.node=="myMusic" && c.id) {
                                if (c.id=="randomplay") {
                                    if (!queryParams.party) {
                                        let item = { title: i18n("Random Mix"),
                                                            svg: "dice-multiple",
                                                            id: RANDOM_MIX_ID,
                                                            type: "app",
                                                            weight: c.weight ? parseFloat(c.weight) : 100 };
                                        view.myMusic.push(item);
                                        view.myMusicOther.push(item);
                                    }
                                } else if (!c.id.startsWith("myMusicSearch") && !c.id.startsWith("opmlselect") && !view.stdItems.has(c.id)) {
                                    var command = browseBuildCommand(view, c, "go", false);
                                    var item = { title: c.text,
                                                 command: command.command,
                                                 params: command.params,
                                                 weight: c.weight ? parseFloat(c.weight) : 100,
                                                 id: MUSIC_ID_PREFIX+c.id,
                                                 type: "group",
                                                 icon: undefined
                                                };
                                    var type = 2;

                                    if (c.id == "dynamicplaylist") {
                                        item.svg = "dice-list";
                                        item.icon = undefined;
                                    } else if (c.id.startsWith("trackstat")) {
                                        item.icon = "bar_chart";
                                    } else if (c.id.startsWith("artist")) {
                                        item.svg = "artist";
                                        item.icon = undefined;
                                        type = 0;
                                    } else if (c.id.startsWith("playlists")) {
                                        item.icon = "list";
                                        item.section = SECTION_PLAYLISTS;
                                    } else if (c.id == "moods") {
                                        item.svg = "magic-wand";
                                        item.icon = undefined;
                                    } else if (c.id == "custombrowse" || (c.menuIcon && c.menuIcon.endsWith("/custombrowse.png"))) {
                                        if (command.params.length==1 && command.params[0].startsWith("hierarchy:new")) {
                                            item.limit=LMS_NEW_MUSIC_LIMIT;
                                        }
                                        if (c.id.startsWith("artist")) {
                                            item.svg = "artist";
                                            item.icon = undefined;
                                            type = 0;
                                        } else if (c.id.startsWith("genre")) {
                                            item.svg = "genre";
                                            item.icon = undefined;
                                        } else {
                                            type = c.id.startsWith("artist")
                                                    ? 0
                                                    : c.id.startsWith("new") || c.id.startsWith("album")
                                                    ? 1
                                                    : 2;

                                            item.icon = c.id.startsWith("new") ? "new_releases" :
                                                        c.id.startsWith("album") ? "album" :
                                                        c.id.startsWith("artist") ? "group" :
                                                        c.id.startsWith("decade") || c.id.startsWith("year") ? "date_range" :
                                                        c.id.startsWith("playlist") ? "list" :
                                                        c.id.startsWith("ratedmysql") ? "star" : undefined;
                                        }
                                    } else if (c.icon) {
                                        if (c.icon.endsWith("/albums.png")) {
                                            item.icon = "album";
                                            type = 1;
                                        } else if (c.icon.endsWith("/artists.png")) {
                                            item.svg = "artist";
                                            item.icon = undefined;
                                            type = 0;
                                        } else if (c.icon.endsWith("/genres.png")) {
                                            item.svg = "genre";
                                            item.icon = undefined;
                                        }
                                    }
                                    if (undefined==item.icon && undefined==item.svg) {
                                        if (mapIcon(c)) {
                                            item.svg = c.svg;
                                            item.icon = c.icon;
                                        } else {
                                            item.icon = "music_note";
                                        }
                                    }
                                    if (getField(item, "genre_id:")>=0) {
                                        item['mapgenre']=true;
                                    }
                                    view.myMusic.push(item);
                                    if (type==0) {
                                        view.myMusicArtist.push(item);
                                    } else if (type==1) {
                                        view.myMusicRelease.push(item);
                                    } else {
                                        view.myMusicOther.push(item);
                                    }
                                }
                            }
                        }
                        view.processMyMusicMenu();
                    }
                    view.fetchingItem = undefined;
                }).catch(err => {
                    view.fetchingItem = undefined;
                    logAndShowError(err);
                });
            }
        }
    }).catch(err => {
        view.fetchingItem = undefined;
        logAndShowError(err);
    });
}

function browseAddPinned(view, pinned) {
    for (var len=pinned.length, i=len-1; i>=0; --i) {
        if (undefined==pinned[i].command && undefined==pinned[i].params && undefined!=pinned[i].item) { // Previous pinned apps
            var command = browseBuildCommand(view, pinned[i].item);
            pinned[i].params = command.params;
            pinned[i].command = command.command;
            pinned[i].image = pinned[i].item.image;
            pinned[i].icon = pinned[i].item.icon;
            pinned[i].item = undefined;
        }
        pinned[i].menu = undefined == pinned[i].url ? [RENAME_ACTION, UNPIN_ACTION] : [PLAY_ACTION, INSERT_ACTION, ADD_ACTION, DIVIDER, RENAME_ACTION, UNPIN_ACTION];
        view.options.pinned.add(pinned[i].id);
        view.top.unshift(pinned[i]);
    }
    if (view.history.length<1) {
        view.items = view.top;
    }
    for (var i=0, len=view.myMusic.length; i<len; ++i) {
        view.myMusic[i].menu=[view.options.pinned.has(view.myMusic[i].id) ? UNPIN_ACTION : PIN_ACTION];
    }
    view.saveTopList();
    removeLocalStorage("pinned");
}

function browsePin(view, item, add, mapped) {
    var index = -1;
    var lastPinnedIndex = -1;
    for (var i=0, len=view.top.length; i<len; ++i) {
        if (view.top[i].id == (item.isRadio ? item.presetParams.favorites_url : item.id)) {
            index = i;
            break;
        } else if (!view.top[i].id.startsWith(TOP_ID_PREFIX)) {
            lastPinnedIndex = i;
        }
    }

    if (add && index==-1) {
        if (item.mapgenre && !mapped) {
            var field = getField(item, "genre_id:");
            if (field>=0) {
                lmsCommand("", ["material-skin", "map", item.params[field]]).then(({data}) => {
                    if (data.result.genre) {
                        item.params[field]="genre:"+data.result.genre;
                        browsePin(view, item, add, true);
                    }
                });
                return;
            }
        }
        // Convert integer role to name, if user-defined
        var field = getField(item, "role_id:");
        if (field>=0) {
            let val = parseInt(item.params[field].split(':')[1]);
            if (!isNaN(val) && val>20) {
                let role = lmsOptions.userDefinedRoles[val];
                if (undefined!=role) {
                    item.params[field]="role_id:"+role.role;
                }
            }
        }
        if (item.isRadio) {
            view.top.splice(lastPinnedIndex+1, 0,
                            {id: item.presetParams.favorites_url, title: item.title, image: item.image, icon: item.icon, svg: item.svg, isPinned: true,
                             url: item.presetParams.favorites_url, menu: [PLAY_ACTION, INSERT_ACTION, ADD_ACTION, DIVIDER, RENAME_ACTION, UNPIN_ACTION],
                             weight: undefined==item.weight ? 10000 : item.weight});
        } else if (item.stdItem==STD_ITEM_RANDOM_MIX) {
            view.top.splice(lastPinnedIndex+1, 0,
                {id: item.id, title: item.title, svg: item.svg, isPinned: true, stdItem: item.stdItem,
                 menu: [PLAY_ACTION, DIVIDER, UNPIN_ACTION], weight: 10000});
        } else if (item.id==START_RANDOM_MIX_ID) {
            view.top.splice(lastPinnedIndex+1, 0,
                {id: item.id, title: item.title, svg: item.svg, isPinned: true, menu: [RENAME_ACTION, UNPIN_ACTION], weight: 10000});
        } else if (item.type=='extra') {
            view.top.splice(lastPinnedIndex+1, 0,
                            {id: item.id, title: item.title, icon: item.icon, svg: item.svg, url: item.url, isPinned: true, type:item.type,
                             menu: [RENAME_ACTION, UNPIN_ACTION], weight:10000});
        } else if (item.type=='settingsPlayer') {
            view.top.splice(lastPinnedIndex+1, 0,
                            {id: item.id, title: item.title, image: item.image, icon: item.icon, svg: item.svg, isPinned: true, type:item.type,
                             actions: item.actions, players: item.players, menu: [RENAME_ACTION, UNPIN_ACTION], weight:10000});
        } else {
            var command = browseBuildCommand(view, item, undefined, false);
            var pinItem = {id: item.id, title: item.title, libname: item.libname, image: item.image, icon: item.icon, svg: item.svg, mapgenre: item.mapgenre,
                           command: command.command, params: command.params, isPinned: true, menu: [RENAME_ACTION, UNPIN_ACTION],
                           weight: undefined==item.weight ? 10000 : item.weight, section: item.section, cancache: item.cancache};
            view.top.splice(lastPinnedIndex+1, 0, pinItem);
        }
        if (item.id==START_RANDOM_MIX_ID) {
            lmsOptions.randomMixDialogPinned = true;
        }
        if (view.isTop) {
            view.items = view.grid.use && view.$store.state.detailedHomeItems.length>0 ? view.topExtra.concat(view.top) : view.top;
        }
        view.options.pinned.add(item.id);
        browseUpdateItemPinnedState(view, item);
        view.saveTopList();
        bus.$emit('showMessage', i18n("Pinned '%1' to home screen.", item.title));
        bus.$emit('pinnedChanged', item, true);
    } else if (!add && index!=-1) {
        confirm(i18n("Un-pin '%1'?", item.title), i18n('Un-pin')).then(res => {
            if (res) {
                browseUnpin(view, item, index);
            }
        });
    }
}

function browseUnpin(view, item, index) {
    view.top.splice(index, 1);
    view.options.pinned.delete(item.id);
    browseUpdateItemPinnedState(view, item);
    if (item.id.startsWith(MUSIC_ID_PREFIX)) {
        for (var i=0, len=view.myMusic.length; i<len; ++i) {
            view.myMusic[i].menu=[view.options.pinned.has(view.myMusic[i].id) ? UNPIN_ACTION : PIN_ACTION];
        }
    }
    if (item.id==START_RANDOM_MIX_ID) {
        lmsOptions.randomMixDialogPinned = false;
    }
    view.saveTopList();
    bus.$emit('pinnedChanged', item, false);
    if (view.isTop) {
        view.items = view.grid.use && view.$store.state.detailedHomeItems.length>0 ? view.topExtra.concat(view.top) : view.top;
        view.layoutGrid(true);
    }
}

function browseUpdateItemPinnedState(view, item) {
    if (item.menu) {
        for (var i=0, len=item.menu.length; i<len; ++i) {
            if (item.menu[i] == PIN_ACTION || item.menu[i] == UNPIN_ACTION) {
                item.menu[i] = item.menu[i] == PIN_ACTION ? UNPIN_ACTION : PIN_ACTION;
                break;
            }
        }
        if (item.id.startsWith(TOP_ID_PREFIX)) {
            for (var i=0, len=view.myMusic.length; i<len; ++i) {
                view.myMusic[i].menu=[view.options.pinned.has(view.myMusic[i].id) ? UNPIN_ACTION : PIN_ACTION];
            }
        }
    }
}

function browseReplaceCommandTerms(view, cmd, item) {
    let isPlayListControl = 'playlistcontrol'==cmd.command[0] || 'playlist'==cmd.command[0];
    if (shouldAddLibraryId(cmd)) {
        // Check if command already has library_id
        var haveLibId = false;
        for (var i=0, len=cmd.params.length; i<len; ++i) {
            if (cmd.params[i].startsWith("library_id:")) {
                let id = cmd.params[i].split(":")[1];
                if (undefined!=id && (""+id)!="") {
                    haveLibId = true;
                    cmd.libraryId = id;
                    break;
                }
            }
        }
        if (!haveLibId) { // Command does not have library_id. Use lib from parent command (if set), or user's chosen library
            var libId = view.currentLibId ? view.currentLibId : view.$store.state.library ? view.$store.state.library : LMS_DEFAULT_LIBRARY;
            if (libId) {
                cmd.params.push("library_id:"+libId);
                cmd.libraryId = libId;
            }
        }
    }

    // Replace sort, search terms, and fix tags (ratings and online emblems)
    if (cmd.params.length>0) {
        let isNonArtistAlbumList = false;
        for (var i=0, len=cmd.params.length; i<len; ++i) {
            if (item && item.swapid && cmd.params[i]==item.id) {
                cmd.params[i]=item.swapid;
            } else if (cmd.params[i].startsWith(SORT_KEY+TRACK_SORT_PLACEHOLDER)) {
                var sort=getTrackSort(view.current.stdItem);
                cmd.params[i]=cmd.params[i].replace(SORT_KEY+TRACK_SORT_PLACEHOLDER, (LMS_TRACK_SORTS.has(sort.by) ? SORT_KEY : MSK_SORT_KEY)+sort.by);
                if (sort.rev) {
                    cmd.params.push(MSK_REV_SORT_OPT);
                }
            } else if (cmd.params[i].startsWith(SORT_KEY+ALBUM_SORT_PLACEHOLDER) ||
                       cmd.params[i].startsWith(SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER)) {
                var sort=getAlbumSort(cmd, view.inGenre, undefined!=item ? item : undefined);
                // Remove "sort:album" from "playlistcontrol" - LMS fails on this.
                if (LMS_VERSION<80500 && 'album'==sort.by && isPlayListControl) {
                    cmd.params.splice(i, 1);
                    len-=1;
                    --i;
                    continue;
                }
                cmd.params[i]=cmd.params[i].replace(SORT_KEY+ALBUM_SORT_PLACEHOLDER, SORT_KEY+sort.by)
                                           .replace(SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER, SORT_KEY+sort.by);
                if (sort.rev) {
                    cmd.params.push(MSK_REV_SORT_OPT);
                }
                if (sort.by=="new") {
                    // As this is "sort:new" we need to tell list processing that even though this is "sort:new" its
                    // not from "New Music", so allow sort menu entry.
                    cmd.params.push(MSK_ALLOW_ALBUM_SORTS_MENU);
                }
            } else if (cmd.params[i].startsWith(ALBUM_TAGS_PLACEHOLDER)) {
                cmd.params[i]=cmd.params[i].replace(ALBUM_TAGS_PLACEHOLDER, (lmsOptions.showAllArtists ? ALBUM_TAGS_ALL_ARTISTS : ALBUM_TAGS)+(lmsOptions.groupByReleaseType>0 ? 'W' : ''));
                isNonArtistAlbumList = true;
            } else {
                cmd.params[i]=cmd.params[i].replace(TERM_PLACEHOLDER, view.enteredTerm)
                                           .replace(ARTIST_ALBUM_TAGS_PLACEHOLDER, ARTIST_ALBUM_TAGS)
                                           .replace(ARTIST_TAGS_PLACEHOLDER, ARTIST_TAGS)
                                           .replace(PLAYLIST_TAGS_PLACEHOLDER, PLAYLIST_TAGS);
            }
            if (cmd.params[i].startsWith("tags:")) {
                if (view.$store.state.showRating &&
                    ("tracks"==cmd.command[0] || ("playlists"==cmd.command[0] && cmd.command.length>1 && "tracks"==cmd.command[1])) &&
                    cmd.params[i].indexOf("R")<0) {
                    cmd.params[i]+="R";
                }
                if (lmsOptions.serviceEmblems && ("tracks"==cmd.command[0] || "albums"==cmd.command[0]) && cmd.params[i].indexOf("E")<0) {
                    cmd.params[i]+="E";
                }
            }
        }
        // For non-artist albums, where LMS is set to group releases only for artists, we still want release
        // type so that header can say X Release(s) if there is a mixture. Otherwise it'd say X Album(s)
        if (lmsOptions.groupByReleaseType==1 && (isNonArtistAlbumList || (item && item.noReleaseGrouping))) {
            cmd.params.push(DONT_GROUP_RELEASE_TYPES)
        }
    }
    return cmd;
}

function browseBuildFullCommand(view, item, act, slimBrowseBaseActions) {
    var command = browseBuildCommand(view, item, ACTIONS[act].cmd, undefined, undefined, slimBrowseBaseActions);
    if (command.command.length<1) { // Non slim-browse command
        if (item.stdItem==STD_ITEM_RANDOM_MIX) { // Should no longer actually occur...
            command.command = ["material-skin-client", "rndmix", "name:"+item.title, "act:"+(INSERT_ACTION==act ? "insert" : ACTIONS[act].cmd)];
        } else if (item.url && (!item.id || (!item.id.startsWith("playlist_id:") && !item.id.startsWith("track_id")))) {
            command.command = ["playlist", INSERT_ACTION==act ? "insert" : ACTIONS[act].cmd, item.url, item.title];
        } else if (item.app && item.id) {
            command.command = [item.app, "playlist", INSERT_ACTION==act ? "insert" :ACTIONS[act].cmd, originalId(item.id)];
        } else if (item.isFolderItem || item.isUrl) {
            command.command = ["playlist", INSERT_ACTION==act ? "insert" : ACTIONS[act].cmd, originalId(item.id)];
        } else if (item.id) {
            command.command = ["playlistcontrol", "cmd:"+(act==PLAY_ACTION ? "load" : INSERT_ACTION==act ? "insert" :ACTIONS[act].cmd)];
            if (item.id.startsWith("album_id:") || item.id.startsWith("artist_id:") || item.id.startsWith("work_id:")) {
                var params = undefined!=item.stdItem || undefined!=item.altStdItem ? buildStdItemCommand(item, view.current && item.id==view.current.id ? view.history.length>0 ? view.history[view.history.length-1].command : undefined : view.command).params : item.params;
                for (var i=0, loop = params, len=loop.length; i<len; ++i) {
                    if ( (!lmsOptions.noRoleFilter && (loop[i].startsWith("role_id:"))) ||
                         (!lmsOptions.noGenreFilter && loop[i].startsWith("genre_id:")) ||
                         loop[i].startsWith("artist_id:")) {
                        if (!item.id.startsWith("artist_id:") || !loop[i].startsWith("artist_id:")) {
                            command.command.push(loop[i]);
                        }
                        if (loop[i].startsWith("artist_id:") && !item.id.startsWith("album_id:")) {
                            command.params.push(SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER);
                            if (item.stdItem==STD_ITEM_WORK_COMPOSER && LMS_VERSION>=90100) {
                                command.params.push("work_id:-1");
                            }
                        }
                    } else if ((loop[i].startsWith("composer_id:") || loop[i].startsWith("work_id:") || loop[i].startsWith("performance:") || loop[i].startsWith("album_id:")) &&
                                getIndex(command.params, loop[i].split(':')[0]+":")<0) {
                        command.params.push(loop[i]);
                    }
                }
            } else if (item.id.startsWith("genre_id:")) {
                command.params.push(SORT_KEY+ALBUM_SORT_PLACEHOLDER);
                if (item.stdItem==STD_ITEM_WORK_GENRE && LMS_VERSION>=90100) {
                    command.params.push("work_id:-1");
                }
            } else if (item.id.startsWith("track_id:") && item.work_id && LMS_VERSION>=90100) {
                command.params.push("work_id:-1");
            }

            let id = originalId(item.id);
            if (getIndex(command.params, id.split(':')[0]+":")<0) {
                command.command.push(id);
            }
        }
        command=browseReplaceCommandTerms(view, command);
    }

    if (command.command.length==0) {
        return command;
    }

    // Add params onto command...
    if (command.params.length>0) {
        command.command = command.command.concat(command.params);
    }
    return command;
}

function browseDoList(view, list, act, index) {
    let setMode = lmsOptions.playShuffle ? PLAY_ALL_ACTION==act || PLAY_ACTION ? 0 : PLAY_SHUFFLE_ACTION==act || PLAY_SHUFFLE_ALL_ACTION==act ? 1 : undefined : undefined;
    if (undefined==setMode) {
        browseDoListAction(view, list, act, index);
    } else {
        lmsCommand(view.playerId(), ['playlist', 'shuffle', setMode]).then(({data}) => {
            browseDoListAction(view, list, act, index);
        });
    }
}

function browseDoListAction(view, list, act, index) {
    act = ADD_ALL_ACTION==act ? ADD_ACTION : PLAY_ALL_ACTION==act || PLAY_DISC_ACTION==act || PLAY_SHUFFLE_ACTION==act || PLAY_SHUFFLE_ALL_ACTION==act ? PLAY_ACTION : INSERT_ALL_ACTION==act ? INSERT_ACTION : act;
    // Perform an action on a list of items. If these are tracks, then we can use 1 command...
    if (list[0].id.startsWith("track_id:")) {
        var ids="";
        // for 'insert' the list has been inverted (so that adding one by one works). But
        // as this command will send an ID list we need to revert to original order.
        if (INSERT_ACTION==act) {
            list=list.reverse();
        }
        for (var i=0, len=list.length; i<len; ++i) {
            if (ids.length<1) {
                ids+=originalId(list[i].id);
            } else {
                ids+=","+originalId(list[i].id).split(":")[1];
            }
        }
        var command = browseBuildFullCommand(view, {id:ids, work_id:list[0].work_id}, /*PLAY_ACTION==act && undefined!=index ? ADD_ACTION :*/ act);
        if (command.command.length===0) {
            bus.$emit('showError', undefined, i18n("Don't know how to handle this!"));
            return;
        }
        if (!command.command.includes(ids)) { // Selection from MusicIP mix does not get IDs???
            command.command.push(ids);
        }
        if (PLAY_ACTION==act) {
            if (undefined!=index) {
                command.command.push("play_index:"+index);
            }

            lmsCommand(view.playerId(), ["playlist", "clear"]).then(({data}) => {
                lmsCommand(view.playerId(), command.command).then(({data}) => {
                    bus.$emit('refreshStatus');
                    logJsonMessage("RESP", data);
                    browseSwitchToNowPlaying(view);
                }).catch(err => {
                    logError(err, command.command);
                });
            });
        } else {
            lmsCommand(view.playerId(), command.command).then(({data}) => {
                logJsonMessage("RESP", data);
            }).catch(err => {
                logError(err, command.command);
            });
        }
    } else {
        var commands = [];
        for (var i=0, len=list.length; i<len; ++i) {
            if (list[i].stdItem || (list[i].menu && list[i].menu.length>0 && list[i].menu[0]==PLAY_ACTION)) {
                commands.push({act:PLAY_ACTION==act ? (0==commands.length ? PLAY_ACTION : ADD_ACTION) : act, item:list[i]});
            }
        }
        browseDoCommands(view, commands, PLAY_ACTION==act, 'refreshStatus');
    }
}

function browseDoCommandChunks(view, chunks, npAfterLast, refreshSig) {
    var chunk = chunks.shift();
    lmsCommand(view.playerId(), ["material-skin-client", "command-list", "commands:"+JSON.stringify(chunk)]).then(({data}) => {
        logJsonMessage("RESP", data);
        if (0==chunks.length) { // Last chunk actioned
            if (undefined!=refreshSig) {
                bus.$emit(refreshSig);
                setTimeout(function () { bus.$emit(refreshSig); }.bind(view), 500);
            }
            if (npAfterLast && data && data.result && parseInt(data.result.actioned)>0) {
                browseSwitchToNowPlaying(view);
            }
        } else {
            if (undefined!=refreshSig) {
                // If we have a signal to refresh, then allow a few ms for this to be sent before doing next chunk
                bus.$emit(refreshSig);
                setTimeout(function () { browseDoCommandChunks(view, chunks, npAfterLast, refreshSig); }.bind(view), 10);
            } else {
                browseDoCommandChunks(view, chunks, npAfterLast, refreshSig);
            }
        }
    }).catch(err => {
        logError(err, chunk);
    });
}

function browseDoCommands(view, commands, npAfterLast, refreshSig) {
    if (commands.length<1) {
        return;
    }
    let chunks=[];

    if (PLAY_ACTION==commands[0].act) {
        commands.unshift(["playlist", "clear"]);
    }

    let chunk=[];
    let maxChunkSize = undefined==refreshSig ? 500 : 100;
    for (let i=0, len=commands.length; i<len; ++i) {
        let cmd = commands[i];
        // browseInsertQueue calls this function with pre-built commands, in which case cmd.act is undefined...
        if (undefined!=cmd.act) {
            var command = undefined==cmd.act ? cmd : browseBuildFullCommand(view, cmd.item, cmd.act);
            if (command.command.length===0) {
                bus.$emit('showError', undefined, i18n("Don't know how to handle this!"));
                return;
            }
            cmd = command.command;
        }
        chunk.push(cmd);
        if (chunk.length==maxChunkSize) {
            chunks.push(chunk);
            chunk = [];
        }
    }
    if (chunk.length>0) {
        chunks.push(chunk);
        chunk = [];
    }
    browseDoCommandChunks(view, chunks, npAfterLast, refreshSig);
}

function browseInsertQueueAlbums(view, indexes, queueIndex, queueSize, tracks) {
    if (indexes.length==0) {
        var commands = [];
        for (let len=tracks.length, i=len-1; i>=0; --i, ++queueSize) {
            commands.push(["playlistcontrol", "cmd:add", "track_id:"+tracks[i]]);
            commands.push(["playlist", "move", queueSize, queueIndex]);
        }
        browseDoCommands(view, commands, false, 'refreshStatus');
    } else {
        let index = indexes.pop();
        var cmd = ["tracks", 0, 1000];
        var itemCommand = browseBuildCommand(view, view.items[index]);
        for (var i=0, loop=itemCommand.params, len=loop.length; i<len; ++i) {
            if (!loop[i].startsWith("tags:")) {
                cmd.push(loop[i]);
            }
        }
        lmsCommand("", cmd).then(({data})=>{
            if (data && data.result && data.result.titles_loop) {
                for (var i=0, loop=data.result.titles_loop, loopLen=loop.length; i<loopLen; ++i) {
                    tracks.push(loop[i].id);
                }
            }
            browseInsertQueueAlbums(view, indexes, queueIndex, queueSize, tracks);
        }).catch(err => {
            logError(err);
        });
    }
}

function browseInsertQueue(view, index, queueIndex, queueSize) {
    var commands = [];
    var indexes = [];
    if ((view.selection.size>1) || (-1==index && view.selection.size>0)) {
        var sel = Array.from(view.selection);
        indexes = sel.sort(function(a, b) { return a<b ? 1 : -1; });
    } else if (-1==index) {
        return;
    } else {
        indexes=[index];
    }

    if (view.items[indexes[0]].id.startsWith("album_id:")) {
        browseInsertQueueAlbums(view, indexes, queueIndex, queueSize, []);
    } else if (view.items[indexes[0]].id.startsWith("track_id:")) {
        for (let i=0, len=indexes.length; i<len; ++i, ++queueSize) {
            commands.push(["playlistcontrol", "cmd:add", originalId(view.items[indexes[i]].id)]);
            commands.push(["playlist", "move", queueSize, queueIndex]);
        }
        browseDoCommands(view, commands, false, 'refreshStatus');
    } else {
        for (let i=0, len=indexes.length; i<len; ++i, ++queueSize) {
            var command = browseBuildFullCommand(view, view.items[indexes[i]], ADD_ACTION);
            if (command.command.length>0) {
                commands.push(command.command);
                commands.push(["playlist", "move", queueSize, queueIndex]);
            }
        }
        browseDoCommands(view, commands, false, 'refreshStatus');
    }
    view.clearSelection();
}

function browsePlayerChanged(view) {
    if (view.current && view.current.id==TOP_APPS_ID) {
        view.refreshList(true);
    } else if (view.history.length>1 && view.history[1].current.id==TOP_APPS_ID) {
        view.history[1].needsRefresh = true;
    }
}

function browseAddToPlaylist(view, urls, playlist, pos, plen) {
    var commands = [];
    for (let i=0, len=urls.length; i<len; ++i) {
        commands.push(["playlists", "edit", playlist, "cmd:add", "url:"+urls[i]]);
        if (undefined!=pos && undefined!=plen) {
            commands.push(["playlists", "edit", "cmd:move", playlist, "index:"+plen, "toindex:"+pos]);
            plen++;
            pos++;
        }
    }

    browseDoCommands(view, commands, false, undefined!=pos && undefined!=plen ? 'refreshPlaylist' : undefined);
}

function browseAddExtra(view, html) {
    if (view.items.length==1 && view.items[0].type=='html') {
        view.items[0].title+="<br/><br/>"+html;
    } else if (1==view.items.length==1) {
        view.items[0].title=html;
    } else if (0==view.items.length) {
        view.items=[{ title: html, type: "html", id: (undefined==view.current ? "xxx" : view.current.id)+".extra" }];
    }
}

function browseBuildInfoHtml(view) {
    if (undefined!=view.extraInfo) {
        let html = "";
        let firstEntry = true;
        let infoTypes = [];
        infoTypes.push.apply(infoTypes, ARTIST_TYPES);
        infoTypes.push("years");
        infoTypes.push("genres");
        for (let i=0, len=infoTypes.length; i<len; ++i) {
            let type = infoTypes[i];
            if (undefined!=view.extraInfo[type]) {
                if (firstEntry) {
                    firstEntry = false;
                    html+="<p><b>" + i18n("Details") + "</b><br/><table class=\"np-html-sect\">";
                }
                let key = "genres"==type
                            ? i18n("Genre")
                            : "years"==type
                            ? i18n("Year")
                            : "albumartist"==type
                            ? i18n("Album artist")
                            : "trackartist"==type
                            ? undefined==view.extraInfo["artist"] ? i18n("Artist") : i18n("Track artist")
                            : "artist"==type
                            ? i18n("Artist")
                            : "composer"==type
                            ? i18n("Composer")
                            : "conductor"==type
                            ? i18n("Conductor")
                            : "band"==type
                            ? i18n("Band/orchestra")
                            : undefined;
                if (undefined==key) {
                    let pos = ARTIST_TYPES.indexOf(type);
                    if (pos>=0) {
                        let role = lmsOptions.userDefinedRoles[ARTIST_TYPE_IDS[pos]];
                        if (undefined!=role) {
                            key = role.name;
                        }
                    }
                }
                if (undefined==key) {
                    key = i18n("Artist");
                }
                html+="<tr><td>"+key+":&nbsp;</td><td>"+view.extraInfo[type].join(SEPARATOR_HTML)+"</td></tr>";
            }
        }
        if (!firstEntry) {
            html+="</table>"
        }
        return html;
    }
    return undefined;
}

function browseFetchExtra(view, fetchArtists) {
    let item = view.current;
    let infoHtml = browseBuildInfoHtml(view);

    view.extra = undefined;
    if (!fetchArtists) {
        if (infoHtml!=undefined) {
            view.extra = { html:infoHtml, id: item.id };
        }
        return;
    }

    let title = item.noReleaseGrouping ? item.title.split(SEPARATOR)[0] : item.title;
    lmsCommand("", ["material-skin", "similar", "artist:"+title]).then(({data}) => {
        let html = undefined;
        if (data && data.result && data.result.similar_loop) {
            logJsonMessage("RESP", data);
            if (data.result.similar_loop.length>0) {
                let items = [];
                for (let i=0, loop=data.result.similar_loop, len=loop.length; i<len; ++i) {
                    items.push("<obj class=\"link-item\" onclick=\"nowplayingSearch(\'"+escape(loop[i].artist)+"\')\">" + loop[i].artist + "</obj>");
                }
                html="<br/><p><b>" + i18n("Similar artists") + "</b><br/><br/>"+items.join(SEPARATOR_HTML)+"</p>";
            }
        }

        if (undefined!=infoHtml) {
            html = undefined==html ? "" : (html+"<br/>");
            html += infoHtml;
        }
        if (undefined!=html) {
            if (undefined==view.fetchingItem) { // Have response already so can append
                browseAddExtra(view, html);
            } else {
                view.extra = { html:html, id: item.id };
            }
        }
    }).catch(err => {
        if (undefined!=infoHtml) {
            if (undefined==view.fetchingItem) { // Have response alreadty so can append
                browseAddExtra(view, infoHtml);
            } else {
                view.extra = { html:infoHtml, id: item.id };
            }
        }
    });
}

function browseGoToItem(view, cmd, params, title, page, clearHistory, subtitle) {
    view.clearSelection();
    if (view.$store.state.desktopLayout) {
        if ('now-playing'==page && view.nowPlayingExpanded) {
            page = NP_EXPANDED;
        }
    } else {
        view.$store.commit('setPage', 'browse');
    }
    if (undefined==clearHistory || clearHistory) {
        browseGoHome(view, false);
    }
    if ('genre'==cmd || 'year'==cmd) {
        let item = {id:'click.'+cmd+'.'+params,
                    actions: { go: { params: { mode:'genre'==cmd?'artists':'albums'}}},
                    title:/**/'CLICK: '+title,
                    type:'click',
                    image: 'genre'==cmd && lmsOptions.genreImages ? "material/genres/" + title.toLowerCase().replace(/[^0-9a-z]/gi, '') : undefined};
        if ('genre'==cmd) {
            item.actions.go.params['genre_id']=params;
        } else {
            item.actions.go.params['year']=params;
        }
        var len = view.history.length;
        if (undefined==view.current) {
            view.current = {id:'XXXX', title:/**/'?'}; // Create fake item here or else view toggle breaks?
        }
        browseClick(view, item);
        if (view.history.length>len) {
            view.prevPage = page;
        }
    } else if (LMS_VERSION>=90100 && 'albums'==cmd) {
        // With LMS9.1+ try to get portraitid to use for artist image in toolbar
        let artist_id = getParamVal({params:params}, 'artist_id:', undefined);
        if (undefined==artist_id) {
            view.fetchItems(browseReplaceCommandTerms(view, {command:cmd, params:params}), {cancache:false, id:params[0], title:title, subtitle:subtitle, stdItem:params[0].startsWith("artist_id:") ? STD_ITEM_ARTIST : STD_ITEM_ALBUM}, page);
        } else {
            lmsCommand(view.playerId(), ['artists', 0, 1, 'tags:4', 'artist_id:'+artist_id]).then(({data}) => {
                if (data && data.result && data.result.artists_loop && 1==data.result.artists_loop.length && data.result.artists_loop[0].portraitid) {
                    params.push('material_skin_portraitid:'+data.result.artists_loop[0].portraitid);
                }
                view.fetchItems(browseReplaceCommandTerms(view, {command:cmd, params:params}), {cancache:false, id:params[0], title:title, subtitle:subtitle, stdItem:params[0].startsWith("artist_id:") ? STD_ITEM_ARTIST : STD_ITEM_ALBUM}, page);
            }).catch(err => {
                view.fetchItems(browseReplaceCommandTerms(view, {command:cmd, params:params}), {cancache:false, id:params[0], title:title, subtitle:subtitle, stdItem:params[0].startsWith("artist_id:") ? STD_ITEM_ARTIST : STD_ITEM_ALBUM}, page);
            });
        }
    } else {
        view.fetchItems(browseReplaceCommandTerms(view, {command:cmd, params:params}), {cancache:false, id:params[0], title:title, subtitle:subtitle, stdItem:cmd[0]=="works" ? STD_ITEM_WORK_COMPOSER : (params[0].startsWith("artist_id:") ? STD_ITEM_ARTIST : STD_ITEM_ALBUM)}, page);
    }
}

function getFavItemId(item, repl) {
    if (item.id.startsWith("item_id:")) {
        return item.id.replace("item_id:", repl);
    }
    if (item.params && item.params.item_id) {
        return repl+item.params.item_id;
    }
    if (item.actions && item.actions.go && item.actions.go.params && item.actions.go.params.item_id) {
        return repl+item.actions.go.params.item_id;
    }
    return undefined;
}

const BROWSE_DRAG_DURATION = 200; // ms
const BROWSE_DRAG_EVENTS = {dragenter:browseDragOver, dragover:browseDragOver, drop:browseDrop, dragend:browseDragCancel};
const BROWSE_DROP_TIMEOUT = 5000; // ms to wait for the changed list
const BROWSE_FOLDER_EDGE = 0.25; // Part of a folder, at each end, where items are dropped beside and not into it

// While an item of the home screen, a favorite, or tracks of a playlist are dragged the others move out of the way, so that
// the screen always shows how it would look after dropping. This only moves what is on screen, and does not change the list
// itself.
function browseDragStart(view, index, ev) {
    if (undefined!=view.itemDrag) { // Browsers don't always send 'dragend'
        browseDragStop(view);
    }
    let shown = browseDragSiblings(view, index);
    if (shown.length<1) {
        return;
    }
    let isFavorite = browseIsFavorite(view, view.items[index]);
    let from = shown.indexOf(index);
    browseDragListen(view, Object.assign(browseDragLayout(view, shown.length, from, ev.currentTarget), {
        shown:shown,
        from:from,
        dragged:view.selection.size>0 ? shown.flatMap((i, pos) => view.selection.has(i) ? [pos] : []) : [from],
        folders:new Set(isFavorite ? [...shown.keys()].filter(pos => view.items[shown[pos]].isFavFolder) : []),
        sorted:isFavorite && view.$store.state.sortFavorites,
        to:undefined, // Position to move to, and...
        into:undefined, // ...position of the folder to move into
        toParent:false, // Over the header, to move out of the current folder
        parentMoves:isFavorite ? browseParentMoves(getFavItemId(view.items[index], "")) : undefined
    }));
}

// Tracks dragged from the queue are shown as if they were in the playlist already. LMS does not add a track that is in the
// playlist, so leave these out.
function browseQueueDragStart(view) {
    if (undefined==window.mskQueueDrag || !view.current || view.current.section!=SECTION_PLAYLISTS ||
        !view.current.id.startsWith("playlist_id") || view.current.remotePlaylist || view.listSize>LMS_MAX_PLAYLIST_EDIT_SIZE || (undefined!=view.itemDrag && view.itemDrag.dropped)) {
        return;
    }
    let urls = new Set(view.items.map(i => i.trackUrl));
    let ghosts = window.mskQueueDrag.filter(i => !urls.has(i.url) && urls.add(i.url));
    if (undefined!=view.itemDrag) {
        browseDragStop(view);
    }
    let first = view.scrollElement.querySelector('#item0');
    let layout = first ? browseDragLayout(view, view.items.length, 0, first.firstElementChild) : {columns:1, left:0, top:0, height:LMS_LIST_ELEMENT_SIZE};
    browseDragListen(view, Object.assign(layout, {
        shown:[...view.items.keys()],
        dragged:[],
        ghosts:ghosts,
        folders:new Set()
    }));
}

function browseDragListen(view, drag) {
    drag.ids = drag.shown.map(i => browseDragId(view.items[i]));
    drag.listeners = {};
    // Use the document, as items move below the pointer, and to notice when the pointer leaves them
    for (const [name, func] of Object.entries(BROWSE_DRAG_EVENTS)) {
        drag.listeners[name] = e => func(view, e);
        document.addEventListener(name, drag.listeners[name]);
    }
    view.itemDrag = drag;
    // Delay, as otherwise the drag image would be dimmed as well
    setTimeout(() => {
        if (view.itemDrag==drag) {
            view.dragStyles = browseDragStyles(drag);
        }
    }, 0);
}

function browseDragOver(view, ev) {
    let drag = view.itemDrag;
    let toParent = undefined!=drag.parentMoves && view.$el.querySelector('.subtoolbar').contains(ev.target);
    let target = view.scrollElement.contains(ev.target) ? browseDragTarget(drag, browseDragPosition(view, drag, ev.clientX, ev.clientY)) : {};
    if (undefined!=target.to || undefined!=target.into || toParent) {
        ev.preventDefault(); // Otherwise drop is never called!
    }
    if (target.to!=drag.to || target.into!=drag.into || toParent!=drag.toParent) {
        drag.to = target.to;
        drag.into = target.into;
        drag.toParent = view.dropToParent = toParent;
        view.dragGhosts = drag.ghosts && undefined!=drag.to ? {items:drag.ghosts, top:drag.top+(drag.to*drag.height), height:drag.height} : undefined;
        view.dragStyles = browseDragStyles(drag);
        view.dropIndex = undefined==drag.into ? -1 : drag.shown[drag.into];
        scrollAtEdge(view, ev);
    }
}

function browseDrop(view, ev) {
    let drag = view.itemDrag;
    let pos = undefined==drag.into ? drag.to : drag.into;
    if (undefined==pos && !drag.toParent) {
        return;
    }
    view.stopScrolling = true;
    ev.preventDefault();
    bus.$emit('dragActive', false);
    if (drag.dragged.includes(pos)) {
        browseDragStop(view);
        view.dragStyles = {};
        return;
    }
    // Items are where they should be already, so leave them there until we get the changed list
    browseDragUnlisten(drag);
    drag.dropped = true;
    setTimeout(() => {
        if (view.itemDrag==drag) {
            browseDragCancel(view);
        }
    }, BROWSE_DROP_TIMEOUT);
    if (drag.toParent) {
        view.dropToParent = false;
        browseMoveFavorite(view, drag.parentMoves);
        view.history[view.history.length-1].needsRefresh = true;
    } else if (drag.ghosts) {
        browseAddToPlaylist(view, drag.ghosts.map(i => i.url), originalId(view.current.id), pos, view.listSize);
    } else {
        browseMoveDropped(view, drag.shown[pos], undefined!=drag.into);
    }
}

function browseMoveDropped(view, to, isInto) {
    let item = view.items[view.dragIndex];
    let sel = [...view.selection].sort((a, b) => a-b);
    view.clearSelection();
    if (browseIsFavorite(view, item)) {
        let toId = originalId(getFavItemId(view.items[to], ""));
        browseMoveFavorite(view, [[originalId(getFavItemId(item, "")), toId+(isInto ? ".0" : "")]]);
    } else if (view.isTop) {
        let first = undefined==view.items[0].ihe ? 0 : view.topExtra.length;
        view.top = arrayMove(view.top, view.dragIndex-first, to-first);
        view.items = view.grid.use && view.$store.state.detailedHomeItems.length>0 ? view.topExtra.concat(view.top) : view.top;
        view.saveTopList();
        view.layoutGrid(true);
    } else {
        if (sel.length>0) {
            bus.$emit('movePlaylistItems', view.current.id, sel, to);
        } else {
            lmsCommand(view.playerId(), ["playlists", "edit", "cmd:move", originalId(view.current.id), "index:"+view.dragIndex, "toindex:"+to]).then(({data}) => {
                view.refreshList();
            }).catch(err => {
                logAndShowError(err);
                browseDragCancel(view);
            });
        }
        if (lmsOptions.playlistImages) {
            view.history[view.history.length-1].needsRefresh = true;
        }
    }
}

function browseDragItemsChanged(view) {
    let drag = view.itemDrag;
    if (undefined!=drag) {
        if (!drag.dropped) {
            if (drag.shown.every((i, pos) => undefined!=view.items[i] && browseDragId(view.items[i])==drag.ids[pos])) {
                return;
            }
            view.dragIndex = undefined; // This might be another item now
            view.dropIndex = -1;
        }
        browseDragStop(view);
    }
    view.dragStyles = {};
}

// Move items back
function browseDragCancel(view) {
    if (undefined==view.itemDrag) { // The list has changed since
        return;
    }
    let styles = browseDragStyles(Object.assign({}, view.itemDrag, {dragged:[], to:undefined}));
    browseDragStop(view);
    view.dragStyles = styles;
    setTimeout(() => {
        if (view.dragStyles==styles) {
            view.dragStyles = {};
        }
    }, BROWSE_DRAG_DURATION);
}

function browseDragStop(view) {
    browseDragUnlisten(view.itemDrag);
    view.itemDrag = undefined;
    view.dropToParent = false;
    view.dragGhosts = undefined;
}

function browseDragUnlisten(drag) {
    for (const [name, listener] of Object.entries(drag.listeners)) {
        document.removeEventListener(name, listener);
    }
}

// Indexes of the items that the one at index can be sorted with
function browseDragSiblings(view, index) {
    let item = view.items[index];
    let isSibling = i => false;
    if (view.isTop && undefined==item.ihe) {
        isSibling = i => undefined==i.ihe && view.isShownOnHome(i);
    } else if (view.canDrop && item.stdItem==STD_ITEM_PLAYLIST_TRACK && view.current.section==SECTION_PLAYLISTS) {
        isSibling = i => i.stdItem==item.stdItem && view.listSize<=LMS_MAX_PLAYLIST_EDIT_SIZE;
    } else if (view.canDrop && browseIsFavorite(view, item)) {
        isSibling = i => i.draggable && i.iheHdr==item.iheHdr;
    }
    return [...view.items.keys()].filter(i => isSibling(view.items[i]));
}

function browseIsFavorite(view, item) {
    return SECTION_FAVORITES==(item.ihe ? item.section : view.current ? view.current.section : undefined);
}

// How to move a favorite out of its folder, or undefined if it is not in one. It ends up right after the folder, as the
// folder then keeps its ID, which is its position, and can be refreshed. LMS can only insert before an item, so first
// move the favorite before the folder, and then the folder before the favorite.
function browseParentMoves(id) {
    let path = originalId(id).split('.');
    if (path.length<(/^[0-9a-f]{8}$/i.test(path[0]) ? 3 : 2)) {
        return undefined;
    }
    let folder = path.slice(0, -1);
    let next = [...folder.slice(0, -1), parseInt(folder[folder.length-1])+1];
    return [[path.join('.'), folder.join('.')], [next.join('.'), folder.join('.')]];
}

function browseMoveFavorite(view, moves) {
    let command = ["favorites", "move", "from_id:"+moves[0][0], "to_id:"+moves[0][1]];
    lmsCommand(view.playerId(), command).then(({data}) => {
        if (moves.length>1) {
            browseMoveFavorite(view, moves.slice(1));
        } else {
            view.refreshList();
        }
    }).catch(err => {
        logAndShowError(err, i18n("Failed to move favorite!"), command);
        browseDragCancel(view);
    });
}

function browseDragId(item) {
    return item.id+' '+item.title; // IDs of favorites are just their position
}

// Where items are within the scrolled content. Don't use the dragged element later on, as that might show another item
// once it is scrolled out of view.
function browseDragLayout(view, count, from, target) {
    let layout = {columns:1, row:undefined};
    let elem = target;
    if (view.grid.allowed && view.grid.use) {
        let cell = target.parentNode;
        let neighbour = cell.nextElementSibling || cell.previousElementSibling;
        if (cell.parentNode.classList.contains('grid-scroll')) {
            layout.row = cell.parentNode;
        }
        layout.columns = layout.row ? count : view.grid.numColumns;
        layout.width = neighbour ? Math.abs(neighbour.getBoundingClientRect().left - cell.getBoundingClientRect().left) : cell.offsetWidth;
        layout.height = view.gridRowHeight;
    } else {
        elem = target.parentNode; // Listeners of a v-list-tile are on its child
        layout.width = elem.offsetWidth;
        layout.height = LMS_LIST_ELEMENT_SIZE; // offsetHeight misses the space between
    }
    let rect = elem.getBoundingClientRect();
    let moved = new DOMMatrix(getComputedStyle(elem).transform); // Might still move back from the last drag
    let origin = browseDragOrigin(view, layout);
    layout.left = rect.left - moved.m41 - origin.left - ((from % layout.columns) * layout.width);
    layout.top = rect.top - moved.m42 - origin.top - (Math.floor(from / layout.columns) * layout.height);
    return layout;
}

// Where the scrolled content starts
function browseDragOrigin(view, layout) {
    let rect = view.scrollElement.getBoundingClientRect();
    return {left: rect.left - (layout.row ? layout.row.scrollLeft : 0), top: rect.top - view.scrollElement.scrollTop};
}

// Position within the shown items that x,y is at, and which part (0..1) of that. Undefined if it is not at any.
function browseDragPosition(view, drag, x, y) {
    let origin = browseDragOrigin(view, drag);
    let column = (x - origin.left - drag.left) / drag.width;
    let line = (y - origin.top - drag.top) / drag.height;
    if (drag.ghosts) {
        return drag.ghosts.length<1 ? undefined : {pos:Math.max(0, Math.min(Math.floor(line), drag.shown.length))}; // Can also be added at the end
    }
    let last = drag.shown.length - 1;
    if (line<0 || Math.floor(line)>Math.floor(last / drag.columns)) {
        return undefined;
    }
    if (1==drag.columns) {
        return {pos:Math.floor(line), part:line % 1};
    }
    let pos = (Math.floor(line) * drag.columns) + Math.max(0, Math.min(Math.floor(column), drag.columns - 1));
    return pos>last || column>=drag.columns ? {pos:Math.min(pos, last), part:1} : {pos:pos, part:Math.max(0, column) % 1};
}

// Where to move the dragged item. A folder stays where it is until the pointer reaches its far end, otherwise it would
// move away before anything could be dropped into it. Nothing moves aside for an item that is dropped into a folder.
function browseDragTarget(drag, at) {
    if (undefined==at) {
        return {};
    }
    if (at.pos==drag.from || !drag.folders.has(at.pos)) {
        return {to:drag.sorted ? undefined : at.pos};
    }
    if (drag.sorted || (at.part>=BROWSE_FOLDER_EDGE && at.part<=1-BROWSE_FOLDER_EDGE)) {
        return {into:at.pos};
    }
    let before = at.pos>drag.from ? at.pos-1 : at.pos;
    return {to:at.part<BROWSE_FOLDER_EDGE ? before : before+1};
}

function browseDragStyles(drag) {
    let styles = {};
    let order = [...drag.shown.keys()];
    if (undefined!=drag.to && drag.dragged.length>0 && !drag.dragged.includes(drag.to)) {
        order = orderAfterDrop(order.length, drag.dragged, drag.to);
    }
    order.forEach((from, to) => {
        if (drag.ghosts && to>=drag.to) {
            to += drag.ghosts.length;
        }
        let x = ((to % drag.columns) - (from % drag.columns)) * drag.width;
        let y = (Math.floor(to / drag.columns) - Math.floor(from / drag.columns)) * drag.height;
        styles[drag.shown[from]] = {
            transform: from==to ? 'none' : `translate(${x}px, ${y}px)`,
            transition: `transform ${BROWSE_DRAG_DURATION}ms`,
            opacity: drag.dragged.includes(from) ? 0.3 : undefined
        };
    });
    return styles;
}

function browseSelectVLib(view) {
    lmsList("", ["libraries"]).then(({data}) => {
        if (data && data.result && data.result.folder_loop && data.result.folder_loop.length>0) {
            let libraries = [];
            let ids = new Set();
            for (let i=0, len=data.result.folder_loop.length; i<len; ++i) {
                let item = data.result.folder_loop[i];
                item.name = item.name.replace(SIMPLE_LIB_VIEWS, "");
                libraries.push({title:item.name, id:item.id, canremove:2, icon:item.id==view.$store.state.library ? 'radio_button_checked' : 'radio_button_unchecked'});
                ids.add(item.id);
            }
            libraries.sort(titleSort);
            libraries.unshift({title: i18n("All tracks"), id:LMS_DEFAULT_LIBRARY, icon:LMS_DEFAULT_LIBRARY==view.$store.state.library ? 'radio_button_checked' : 'radio_button_unchecked'});
            choose("Select virtual library to use", libraries).then(resp => {
                if (undefined!=resp) {
                    let currentLibId = view.$store.state.library;
                    if (undefined!=resp.item && resp.item.id!=currentLibId) {
                        view.$store.commit('setLibrary', resp.item.id);
                        currentLibId = resp.item.id;
                        if (view.isTop) {
                            view.getHomeExtra();
                        }
                    }
                    if (ids.size!=(resp.items.length-1)) {
                        let currentIds = new Set();
                        for (let i=1, len=resp.items.length; i<len; ++i) {
                            currentIds.add(resp.items[i].id);
                        }
                        let removed = new Set([...ids].filter(x => !currentIds.has(x)));
                        removed.forEach(id => {
                            lmsCommand("", ["material-skin", "delete-vlib", "id:"+id]);
                        });
                        if (removed.has(currentLibId)) {
                            view.$store.commit('setLibrary', LMS_DEFAULT_LIBRARY);
                            if (view.isTop) {
                               view.getHomeExtra();
                            }
                        }
                    }
                }
            });
        }
    });
}

function browseSortCategories(all, artist, release, other) {
    if (undefined==all) {
        return all;
    }
    if (lmsOptions.groupMyMusicCategories && undefined!=artist && undefined!=release && undefined!=other && (artist.length>1 || release.length>1)) {
        let items = [];
        if (artist.length>0) {
            items.push({title:i18n("By Artist"), id:"car", header:true, svg:"artist"});
            artist.sort(weightSort);
            items.push(...artist);
        }
        if (release.length>0) {
            items.push({title:lmsOptions.supportReleaseTypes ? i18n("By Release") :  i18n("By Album"), id:"cal", header:true, svg:"release"});
            release.sort(weightSort);
            items.push(...release);
        }
        if (other.length>0) {
            items.push({title:i18n("Other"), id:"co", header:true, icon:"music_note"});
            other.sort(weightSort);
            items.push(...other);
        }
        return items;
    } else {
        all.sort(weightSort);
        return all;
    }
}

const DEFERRED_LOADED = true;
