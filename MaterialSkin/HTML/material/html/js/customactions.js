/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

var customActions = undefined;
var pluginCustomActions = undefined;

function translate(s) {
    let lang = undefined==lmsOptions.lang ? 'en' : lmsOptions.lang;
    if (undefined==s['title-'+lang]) {
        lang='en';
    }
    if (undefined!=s['title-'+lang]) {
        if (lang!='en' && undefined==s['title-en']) {
            s['title-en'] = s['title'];
        }
        s['title']=s['title-'+lang];
    }
}

function initCustomActions() {
    lmsCommand("", ["material-skin", "plugin-actions"]).then(({data}) => {
        if (data && data.result && data.result.actions) {
            pluginCustomActions = JSON.parse(data.result.actions);
            // Re-emit, as this and the customactions.json fetch below race. "track" and
            // "queue-track" are resolved once, on this event, so whichever lands second
            // needs to trigger it or those two miss whatever it brought.
            bus.$emit('customActions');
        }
    }).catch(err => {
        window.console.error(err);
    });

    axios.get("/material/customactions.json?r=" + LMS_MATERIAL_REVISION).then(function (resp) {
        customActions = eval(resp.data);
        bus.$emit('customActions');
    }).catch(err => {
        window.console.error(err);
    });
}

function getSectionActions(section, actions, lockedActions, filter) {
    let used = new Set();
    let lists = "pinned"==section ? [customActions] : [customActions, pluginCustomActions];
    for (let l=0, llen=lists.length; l<llen; ++l) {
        let list = lists[l];
        if (list && list[section]) {
            for (let i=0, sect=list[section], len=sect.length; i<len; ++i) {
                if ((lockedActions || !sect[i].locked) && (!sect[i].command || !sect[i].localonly || 'localhost'==location.hostname || '127.0.0.1'==location.hostname) && (undefined==filter || undefined==sect[i].filter || filter.startsWith(sect[i].filter))) {
                    if (undefined!=sect[i].title) {
                        translate(sect[i]);
                        // Ensure we only use the same title once...
                        if (used.has(sect[i].title)) {
                            continue;
                        }
                    }
                    if (undefined!=sect[i].toolbar && undefined!=sect[i].toolbar.title) {
                        translate(sect[i].toolbar);
                    }
                    actions.push(sect[i]);
                    if (undefined!=sect[i].title) {
                        used.add(sect[i].title);
                    }
                }
            }
        }
    }
}

const NO_ALL_PLAYER_ACTIONS = new Set(['item', 'artist', 'album', 'track', 'queue-track', 'year', 'genre', 'settings', 'playlist', 'playlist-track', 'album-track']);

function getCustomActions(id, lockedActions, filter, ignoreAllPlayerActions) {
    let actions = [];
    if (customActions || pluginCustomActions) {
        if (undefined==id) {
            getSectionActions('system', actions, lockedActions);
        } else if (id.endsWith('-dialog')) {
            getSectionActions(id, actions, lockedActions);
        } else {
            if (!NO_ALL_PLAYER_ACTIONS.has(id)) {
                getSectionActions('allplayers', actions, lockedActions && !ignoreAllPlayerActions);
            }
            getSectionActions(id, actions, lockedActions, filter);
        }
    }
    return actions.length>0 ? actions : undefined;
}

// The actions for the menu of a queue or now-playing track: those of its section, as resolved by getCustomActions, whose
// "filter" its URL starts with. One with a "state" has two forms, e.g. "Like" and "Unlike". Its "state" is an LMS command
// that replies "active":0 if the action applies as it is, or "active":1 if the fields in its "active" (title, icon,
// lmscommand, ...) replace its own.
//
// The menu opens once all states are known, or after 500ms. Until its reply arrives, an action has the form for
// "active":0, which is by far the most common, and is then updated in place. Its "titles" are those of both forms, for the
// menu to reserve their width: neither an entry nor the size of an open menu changes. It is "pending" as long as its state
// is not known.
function getTrackCustomActions(sectionActions, player, track) {
    let {actions, replies} = askCustomActions(sectionActions, player, track);
    let timeout = new Promise(resolve => setTimeout(resolve, 500));
    return Promise.race([Promise.all(replies), timeout]).then(() => actions);
}

// The actions of getTrackCustomActions at once, the pending ones in the form for "active":0, and the replies to come
function askCustomActions(sectionActions, player, track) {
    let actions = (sectionActions || []).filter(action => undefined==action.filter || undefined==track.url || track.url.startsWith(action.filter))
                                        .map(action => Object.assign({titles:action.title+'\n'+Object.assign({}, action, action.active).title,
                                                                      pending:undefined!=action.state, base:action}, action));
    let replies = actions.filter(action => action.pending).map(action => {
        let command = action.state.map(param => doReplacements(param, player, track));
        return lmsCommand(player.id, command).then(({data}) => {
            // Unless performed meanwhile
            if (action.pending) {
                setActionForm(action, data.result.active);
            }
        }).catch(err => {
            window.console.error(err);
        });
    });
    return {actions:actions, replies:replies};
}

// Give an action returned by getTrackCustomActions its form for a reply of "active"
function setActionForm(action, active) {
    let form = [{}, action.base.active][active];
    Object.assign(action, action.base, form, {pending:undefined==form, isActive:active});
}

function performCustomAction(action, player, item) {
    if (undefined!=action.prompt) {
        confirm(action.prompt, i18n('Yes')).then(res => {
            if (res) {
                doCustomAction(action, player, item);
            }
        });
    } else {
        return doCustomAction(action, player, item);
    }
}

const ACTION_KEYS = ['ID', 'NAME', 'ARTISTID', 'ARTISTNAME', 'ALBUMID', 'ALBUMNAME', 'TRACKID', 'TRACKNAME',
                     'TRACKNUM', 'DISC', 'GENREID', 'GENRENAME', 'YEAR', 'PLAYLISTID', 'PLAYLISTNAME', 'COMPOSER',
                     'CONDUCTOR', 'BAND', 'LANG', 'FAVURL', 'TITLE', 'ITEMID', 'SERVICE', 'SUBTITLE', 'URL'];

function doReplacements(string, player, item) {
    let val = ''+string;
    if (undefined!=player) {
        val=val.replaceAll("$ID", player.id).replaceAll("$NAME", player.name);
    }
    if (undefined!=item) {
        if (undefined!=item.artist_id) {
            val=val.replaceAll("$ARTISTID", item.artist_id);
        }
        if (undefined!=item.album_id) {
            val=val.replaceAll("$ALBUMID", item.album_id);
        }
        if (undefined!=item.genre_id) {
            val=val.replaceAll("$GENREID", item.genre_id);
        }
        if (undefined!=item.year) {
            val=val.replaceAll("$YEAR", item.year);
        }
        if (undefined!=item.tracknum) {
            val=val.replaceAll("$TRACKNUM", item.tracknum);
        }
        if (undefined!=item.disc) {
            val=val.replaceAll("$DISC", item.disc);
        }
        if (undefined!=item.image) {
            val=val.replaceAll("$IMAGE", item.image);
        }
        if (undefined!=item.id) {
            let id = originalId(''+item.id);
            if (id.startsWith("artist_id:")) {
                val=val.replaceAll("$ARTISTID", id.split(':')[1]);
            } else if (id.startsWith("album_id:")) {
                val=val.replaceAll("$ALBUMID", id.split(':')[1]);
            } else if (id.startsWith("genre_id:")) {
                val=val.replaceAll("$GENREID", id.split(':')[1]);
            } else if (id.startsWith("year:")) {
                val=val.replaceAll("$YEAR", id.split(':')[1]);
            } else if (id.startsWith("playlist_id:")) {
                val=val.replaceAll("$PLAYLISTID", id.split(':')[1]);
            } else if (id.indexOf(':')>0) {
                val=val.replaceAll("$TRACKID", id.split(':')[1]);
            }
            val=val.replaceAll("$ITEMID", id);
        }
        if (undefined!=item.artist) {
            val=val.replaceAll("$ARTISTNAME", item.artist);
        }
        if (undefined!=item.album) {
            val=val.replaceAll("$ALBUMNAME", item.album);
        }
        if (undefined!=item.composer) {
            val=val.replaceAll("$COMPOSER", item.composer);
        }
        if (undefined!=item.conductor) {
            val=val.replaceAll("$CONDUCTOR", item.conductor);
        }
        if (undefined!=item.band) {
            val=val.replaceAll("$BAND", item.band);
        }
        if (undefined!=item.title) {
            if (undefined!=item.id) {
                let id = ''+item.id;
                if (id.startsWith("artist_id:")) {
                    val=val.replaceAll("$ARTISTNAME", item.title);
                } else if (id.startsWith("album_id:")) {
                    val=val.replaceAll("$ALBUMNAME", item.title);
                } else if (id.startsWith("genre_id:")) {
                    val=val.replaceAll("$GENRENAME", item.title);
                } else if (!id.startsWith("year:")) {
                    val=val.replaceAll("$TRACKNAME", item.title);
                } else if (id.startsWith("playlist_id:")) {
                    val=val.replaceAll("$PLAYLISTNAME", item.title);
                } else {
                    val=val.replaceAll("$TRACKNAME", item.title);
                }
            } else {
                val=val.replaceAll("$TRACKNAME", item.title);
            }
            val=val.replaceAll("$TITLE", item.title);
        }
        if (undefined!=item.presetParams && undefined!=item.presetParams.favorites_url) {
            val=val.replaceAll("$FAVURL", item.presetParams.favorites_url);
        }
        // Queue and now-playing tracks have their own URL, but no favorites_url.
        if (undefined!=item.url) {
            val=val.replaceAll("$URL", item.url);
        }
        // Online/app browse items: the service the item was browsed from, and the raw
        // second line (e.g. "Artist (Year)") - see browse-resp.js item_loop handling.
        if (undefined!=item.service) {
            val=val.replaceAll("$SERVICE", item.service);
        }
        if (undefined!=item.subtitle) {
            val=val.replaceAll("$SUBTITLE", item.subtitle);
        }
    }
    val=val.replaceAll("$HOST", window.location.hostname);
    val=val.replaceAll("$LANG", undefined==lmsOptions.lang ? 'en' : lmsOptions.lang);
    for (var i=0, len=ACTION_KEYS.length; i<len; ++i) {
        val = val.replaceAll("+$"+ACTION_KEYS[i], "").replaceAll("$"+ACTION_KEYS[i]+"+", "").replaceAll("$"+ACTION_KEYS[i], "");
    }
    return val;
}

// A plugin's lmsbrowse action can ask for the page it opens to be an online artist's page ("type":"artist"
// in its lmsbrowse), so the page gets the artist header and image as one opened from an "artist-link" row does.
function customActionPage(action, page, image) {
    if (action.lmsbrowse && "artist"==action.lmsbrowse.type) {
        page.stdItem = STD_ITEM_ONLINE_ARTIST;
        if (undefined!=image) {
            page.image = image;
        }
    }
    return page;
}

function doCustomAction(action, player, item) {
    if (action.iframe) {
        let title = action.title;
        if (action.toolbar && action.toolbar.title) {
            title = action.toolbar.title;
        }
        bus.$emit('dlg.open', 'iframe', doReplacements(action.iframe, player, item), doReplacements(title, player, item));
    } else if (action.weblink) {
        window.open(doReplacements(action.weblink, player, item));
    } else if (action.command) {
        lmsCommand("", ["material-skin", "command", "cmd:"+doReplacements(action.command, player, item)]);
    } else if (action.script) {
        eval(doReplacements(action.script, player, item));
    } else if (action.lmscommand) {
        let command = [];
        for (let i=0, len=action.lmscommand.length; i<len; ++i) {
            command.push(doReplacements(action.lmscommand[i], player, item));
        }
        // Its state may still be unknown, the form is the one for "active":0 then, and can arrive before the reply to this
        let active = action.isActive ? 0 : 1;
        lmsCommand(undefined==player ? "" : player.id, command).then(() => {
            if (undefined!=action.state) {
                bus.$emit('trackActionToggled', action, item, active);
            }
        }).catch(err => {
            bus.$emit('showError', undefined, i18n("'%1' failed", action.title));
        });
    } else if (action.lmsbrowse && action.lmsbrowse.command && action.lmsbrowse.params) {
        let cmd ={command: [], params: []};
        for (let i=0, len=action.lmsbrowse.command.length; i<len; ++i) {
            cmd.command.push(doReplacements(action.lmsbrowse.command[i], player, item));
        }
        for (let i=0, len=action.lmsbrowse.params.length; i<len; ++i) {
            cmd.params.push(doReplacements(action.lmsbrowse.params[i], player, item));
        }
        return cmd;
    }
}
