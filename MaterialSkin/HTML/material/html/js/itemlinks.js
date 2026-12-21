/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

function browseItem(event, cmd, params, title, page, subtitle) {
    if (lmsNumVisibleMenus>0 || ('queue'==page && lmsQueueSelectionActive)) { // lmsNumVisibleMenus defined in store.js
        return;
    }
    event.stopPropagation();
    bus.$emit("browse", cmd, params, unescape(title), page, page!="browse", subtitle);
    bus.$emit('linkClicked');
}

function show_artist(event, id, title, page) {
    browseItem(event, ["albums"], ["artist_id:"+id, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER], unescape(title), page);
}

function showAlbum(event, album_id, artist_id, title, page, subtitle) {
    browseItem(event, ["tracks"], ["album_id:"+album_id, "material_skin_artist_id:"+artist_id, trackTags(true), SORT_KEY+"tracknum"], unescape(title), page, undefined==subtitle ? subtitle : unescape(subtitle));
}

function showWork(event, workid, work, performance, composer, page) {
    var cmd = ["work_id:"+workid, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER];
    if (undefined!=performance && performance.length>0) {
        cmd.push("performance:"+performance);
    }
    browseItem(event, ["albums"], cmd, unescape(work), page, unescape(composer));
}

function showArtistRole(event, id, title, page, role) {
    browseItem(event, ["albums"], ["artist_id:"+id, ARTIST_ALBUM_TAGS, SORT_KEY+ARTIST_ALBUM_SORT_PLACEHOLDER, "role_id:"+role], unescape(title), page);
}

function show_albumartist(event, id, title, page) {
    showArtistRole(event, id, title, page, "ALBUMARTIST");
}

function show_composer(event, id, title, page) {
    showArtistRole(event, id, title, page, "COMPOSER");
}

function show_composer_works(event, id, title, page) {
    browseItem(event, ["works"], ["artist_id:"+id, "include_online_only_artists:1"], unescape(title), page);
}

function show_conductor(event, id, title, page) {
    showArtistRole(event, id, title, page, "CONDUCTOR");
}

function show_band(event, id, title, page) {
    showArtistRole(event, id, title, page, "BAND");
}

function show_genre(event, id, title, page) {
    // Just 'id' here no 'genre_id:' prefix!
    browseItem(event, ["genre"], id, unescape(title), page);
}

function show_year(event, val, title, page) {
    browseItem(event, ["year"], val, title, page);
}

function show_userrole(event, id, title, page, role) {
    showArtistRole(event, id, title, page, role);
}

// Link to a work, as in the work line of a group header
function buildWorkLink(i, page, cls) {
    return "<obj class=\"link-item"+(cls ? " "+cls : "")+"\" onclick=\"showWork(event, "+i.work_id+",\'"+escape(i.work)+"\',\'"+(i.performance ? escape(i.performance) : "")+"\',\'"+(i.composer ? escape(i.composer) : "")+"\',\'"+page+"\')\">"+i.work+"</obj>";
}

// Track title (as built by trackTitle) with the work in front of it as a link. Undefined if the title has no work in it,
// or links are not shown.
function trackTitleLinks(i, title, page) {
    if (undefined==i.work || undefined==i.work_id || (IS_MOBILE && !lmsOptions.touchLinks)) {
        return undefined;
    }
    let workPrefix = i.work+SEPARATOR;
    let pos = title.indexOf(workPrefix);
    return pos<0 ? undefined : title.substring(0, pos)+buildWorkLink(i, page, "work-link")+title.substring(pos+i.work.length);
}

function buildLink(func, id, str, page, extra) {
    return "<obj class=\"link-item\" onclick=\""+func+"(event, "+id+",\'"+escape(str)+"\', \'"+page+"\'"+
           (undefined==extra ? "" : ","+extra)+")\">" + str + "</obj>";
}

// A streaming service's track has no IDs of its artists and album, but its details have an entry for each. So link to
// these, if the service has details for the ID in the track's URL. This is e.g. 'tidal:214426212'
function onlineTrack(i) {
    let match = undefined==i.url ? null : /^(\w+):\/\/(\d+)(\.\w+)?$/.exec(i.url);
    return match && LMS_TRACK_DETAILS.has(match[1]) ? match[1]+":"+match[2] : undefined;
}

// Where it is played, a service's track links to the service even if it is in the library. Lists of the library keep to that.
function usesOnlineLinks(i, page) {
    return 'browse'!=page && undefined!=onlineTrack(i);
}

// The details of a track ('More') are from LMS, which only knows the library: the artist links to the one there, and the album
// is just text. This is what linkOnlineDetails() needs to link both to the service. Undefined if it is not a service's track.
function onlineDetails(i) {
    let track = onlineTrack(i);
    return undefined==track ? undefined : {track:track, artist:i.artist, album:i.album};
}

// The entries are named e.g. "Artist: NAME", but translated. So those that are just text are found by the names of the track:
// the artists come first, then the album.
function linkOnlineDetails(items, details) {
    let link = (item, act, name, libId) => Object.assign(item, {type:"group", style:undefined, menu:undefined, actions:undefined, presetParams:undefined,
                                                                onlineLink:{track:details.track, act:act, name:name, libId:libId}});
    let missing = [[GOTO_ARTIST_ACTION, details.artist], [GOTO_ALBUM_ACTION, details.album]].filter(m => !isEmpty(m[1]));
    for (let i=0, len=items.length; i<len; ++i) {
        let match = /^[^:]+:\s*(.+)$/.exec(items[i].title);
        let go = items[i].actions && items[i].actions.go ? items[i].actions.go.params : undefined;
        if (!match) {
            continue;
        }
        if (undefined!=go && "albums"==go.mode && undefined!=go.artist_id) {
            if (undefined==go.role_id) { // Else a composer, etc. - and services only have entries for the artists
                link(items[i], GOTO_ARTIST_ACTION, match[1], go.artist_id);
                missing = missing.filter(m => GOTO_ARTIST_ACTION!=m[0]);
            }
        } else if ("text"==items[i].type) {
            let pos = missing.findIndex(m => m[1]==match[1]);
            if (pos>=0) {
                link(items[i], missing[pos][0], match[1]);
                missing.splice(0, pos+1);
            }
        }
    }
}

// 'libId' is the ID of the artist or album in the library, if it has one. That is opened if the service has no entry.
function show_online(event, track, act, title, page, libId) {
    if (lmsNumVisibleMenus>0 || ('queue'==page && lmsQueueSelectionActive)) {
        return;
    }
    event.stopPropagation();
    bus.$emit("browse-online", track, act, unescape(title), page, libId);
    bus.$emit('linkClicked');
}

function buildOnlineLink(i, act, str, page, libId) {
    let track = onlineTrack(i);
    return undefined==track
        ? str
        : "<obj class=\"link-item\" onclick=\"show_online(event, \'"+track+"\',"+act+",\'"+escape(str)+"\', \'"+page+"\'"+(undefined==libId ? "" : ","+libId)+")\">" + str + "</obj>";
}

// Details only name those that the service shows as artist
const ONLINE_ARTIST_TYPES = new Set(["artist", "trackartist", "albumartist"]);

function addArtistLink(item, line, type, func, page, used, plain) {
    let canLink = (!IS_MOBILE || lmsOptions.touchLinks) && !plain;
    let isOnlineType = ONLINE_ARTIST_TYPES.has(type);
    let withoutId = name => canLink && isOnlineType ? buildOnlineLink(item, GOTO_ARTIST_ACTION, name, page) : name;
    let withId = (id, name) => isOnlineType && usesOnlineLinks(item, page)
        ? buildOnlineLink(item, GOTO_ARTIST_ACTION, name, page, id)
        : buildLink(func, id, name, page);
    if (lmsOptions.showAllArtists && undefined!=item[type+"s"] && item[type+"s"].length>1) {
        let canUse = new Set();
        let canUseVals = [];
        for (let i=0, loop=item[type+"s"], len=loop.length; i<len; ++i) {
            if (!used.has(loop[i])) {
                canUse.add(i);
                canUseVals.push(loop[i]);
                used.add(loop[i]);
            }
        }
        if (canUseVals.length<1) {
            return line;
        }
        if (canLink && undefined!=item[type+"_ids"] && item[type+"_ids"].length==item[type+"s"].length) {
            let vals = [];
            for (let i=0, loop=item[type+"s"], len=loop.length; i<len; ++i) {
                if (canUse.has(i)) {
                    vals.push(withId(item[type+"_ids"][i], loop[i]));
                }
            }
            line=addPart(line, vals.join(", "));
        } else {
            line=addPart(line, canUseVals.map(withoutId).join(", "));
        }
    } else {
        let val = item[type];
        if (undefined!=val) {
            if (used.has(val)) {
                return line;
            }
            used.add(val);
            let id = canLink ? item[type+"_id"] : undefined;
            if (undefined==id && canLink && undefined!=item[type+"_ids"]) {
                id = item[type+"_ids"][0];
            }
            if (undefined!=id) {
                line=addPart(line, withId(id, val));
            } else {
                line=addPart(line, withoutId(val));
            }
        }
    }
    return line;
}

function buildArtistLine(i, page, plain, existing, useBandTag, useComposerTag, useConductorTag) {
    var line = undefined;
    var used = new Set();
    var artist = i.trackartist ? i.trackartist : i.artist ? i.artist : i.albumartist;

    if (undefined!=existing) {
        if (existing instanceof Set) {
            existing.forEach(function(v) { used.add(v); });
        } else {
            used.add(existing);
        }
    }
    if (lmsOptions.artistFirst) {
        [line, used] = buildArtists(i, line, page, used, plain);
    }

    if (undefined!=useBandTag ? useBandTag : (i.band && lmsOptions.showBand && useBand(i))) {
        line=addArtistLink(i, line, "band", "show_band", page, used, plain);
    }
    if (undefined!=useConductorTag ? useConductorTag : (i.conductor && lmsOptions.showConductor && useConductor(i))) {
        line=addArtistLink(i, line, "conductor", "show_conductor", page, used, plain);
    }
    if (undefined!=useComposerTag ? useComposerTag : (i.composer && lmsOptions.showComposer && useComposer(i))) {
        line=addArtistLink(i, line, "composer", "show_composer", page, used, plain);
    }

    if (!lmsOptions.artistFirst) {
        [line, used] = buildArtists(i, line, page, used, plain);
    }
    if (undefined!=line && line.startsWith(" | ")) {
        line=line.substr(3);
    }
    try {
        return undefined==line ? line : line.replaceAll('|', '\u2022');
    } catch (e) {
        return undefined==line ? line : line.replace(/\|/g, '\u2022');
    }
}

function buildArtistWithContext(i, page, useBand, useComposer, useConductor) {
    let composers = undefined;
    if (useComposer) {
        composers=addArtistLink(i, composers, "composer", "show_composer", page, new Set(), false);
    }
    let conductors = undefined;
    if (useConductor) {
        conductors=addArtistLink(i, conductors, "conductor", "show_conductor", page, new Set(), false);
    }

    let artists = undefined;
    let used = new Set();
    [artists, used] = buildArtists(i, artists, page, used, false);

    if (undefined==composers && undefined==conductors && undefined==artists) {
        return undefined;
    }

    if (useBand) {
        artists=addArtistLink(i, artists, "band", "show_band", page, used, false);
        if (artists) {
            artists=artists.replace(SEPARATOR, ", ");
        }
    }

    let details = "";
    let haveComp = undefined!=composers;
    let haveCond = undefined!=conductors;
    if (!haveComp && !haveCond) {
        if (undefined!=artists) {
            details += i18n('<obj>by</obj> %1', artists);
        }
    } else {
        let artistFirst = lmsOptions.artistFirst && undefined!=artists;
        let artistLast = !lmsOptions.artistFirst && undefined!=artists

        if (artistFirst) {
            details += i18n('<obj>performed by</obj> %1', artists) + "<br/>";
        }
        if (haveCond) {
            details += i18n('<obj>conducted by</obj> %1', conductors) + (haveComp || artistLast ? "<br/>" : "");
        }
        if (haveComp) {
            details += i18n('<obj>composed by</obj> %1', composers) + (artistLast ? "<br/>" : "");
        }
        if (artistLast) {
            details += i18n('<obj>performed by</obj> %1', artists);
        }
    }
    return details.length>0 ? details.replaceAll("<obj>", "<obj class=\"ext-details\">") : undefined;
}

function buildAlbumLine(i, page, plain, addSubtitle) {
    var line = undefined;
    var remoteTitle = checkRemoteTitle(i);
    if (i.album) {
        var album = i.album;
        if (i.year && i.year>0) {
            album+=" (" + i.year + ")";
        }
        let canLink = (!IS_MOBILE || lmsOptions.touchLinks) && !plain;
        if (canLink && (!i.album_id || usesOnlineLinks(i, page))) {
            album=buildOnlineLink(i, GOTO_ALBUM_ACTION, album, page, i.album_id ? i.album_id : undefined);
        } else if (canLink) {
            let artist = undefined!=i.albumartist ? i.albumartist : i.artist;
            let artist_id = undefined!=i.albumartist_id ? i.albumartist_id : i.artist_id;
            album="<obj class=\"link-item\" onclick=\"showAlbum(event, "+i.album_id+","+artist_id+",\'"+escape(album)+"\',\'"+page+"\',\'"+escape(artist)+"\')\">" + album + "</obj>";
        }
        if (addSubtitle) {
            if (undefined!=i.grouping) {
                album+=SEPARATOR + i.grouping;
            } else if (undefined!=i.discsubtitle) {
                album+=SEPARATOR + i.discsubtitle;
            }
        }
        line=addPart(line, album);
    } else if (remoteTitle && remoteTitle!=i.title) {
        line=addPart(line, remoteTitle);
    }
    if (undefined!=line && line.startsWith(" | ")) {
        line=line.substr(3);
    }
    try {
        return undefined==line ? line : line.replaceAll('|', '\u2022');
    } catch (e) {
        return undefined==line ? line : line.replace(/\|/g, '\u2022');
    }
}

function buildWorkLine(i, page, plain) {
    var line = undefined;
    if (i.work && i.composer) {
        if (i.work_id && (!IS_MOBILE || lmsOptions.touchLinks) && !plain) {
            var composerPart;
            if (i.composers && i.composers.length>1 && i.composer_ids && i.composer_ids.length==i.composers.length) {
                let parts = [];
                for (let c=0; c<i.composers.length; ++c) {
                    parts.push(buildLink('show_composer_works', i.composer_ids[c], i.composers[c], page));
                }
                composerPart = parts.join(SEPARATOR);
            } else {
                var composerId = i.composer_id || (i.composer_ids && i.composer_ids[0]);
                composerPart = composerId ? buildLink('show_composer_works', composerId, i.composer, page) : i.composer;
            }
            var workPart = buildWorkLink(i, page);
            if (i.grouping && i.grouping!=i.work) {
                workPart += SEPARATOR + i.grouping;
            }
            if (i.performance) {
                workPart += SEPARATOR + i.performance;
            }
            line = addPart(line, composerPart + SEPARATOR + workPart);
        } else {
            var work = (i.composers && i.composers.length>1 ? i.composers.join(SEPARATOR) : i.composer) + SEPARATOR + i.work;
            if (i.grouping && i.grouping!=i.work) {
                work += SEPARATOR + i.grouping;
            }
            if (i.performance) {
                work += SEPARATOR + i.performance;
            }
            line = addPart(line, work);
        }
    }
    return line;
}

function buildArtists(i, line, page, used, plain) {
    if (lmsOptions.showAllArtists) {
        if (i.artist) {
            line=addArtistLink(i, line, "artist", "show_artist", page, used, plain);
            used.add(i.artist);
        }
        if (i.trackartist) {
            line=addArtistLink(i, line, "trackartist", "show_artist", page, used, plain);
            used.add(i.trackartist);
        }
        if (i.albumartist) {
            line=addArtistLink(i, line, "albumartist", "show_albumartist", page, used, plain);
            used.add(i.albumartist);
        }
    } else {
        if (i.artist) {
            line=addArtistLink(i, line, "artist", "show_artist", page, used, plain);
            used.add(i.artist);
        } else if (i.trackartist) {
            line=addArtistLink(i, line, "trackartist", "show_artist", page, used, plain);
            used.add(i.trackartist);
        } else if (i.albumartist) {
            line=addArtistLink(i, line, "albumartist", "show_albumartist", page, used, plain);
            used.add(i.albumartist);
        }
    }
    return [line, used];
}
