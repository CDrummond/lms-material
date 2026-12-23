/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

var iconMap = {};
var playerIcons = {};
var playerIdIconMap = {};
var playerIdColorMap = {};
const BAD_ICONS = new Set(['live365_svg.png']);

function getMiscJson(item, name, obj, signal) {
    let cfg = getLocalStorageVal("misc-"+name);
    if (undefined!=cfg) {
        try {
            let data = JSON.parse(cfg);
            if (undefined!=data) {
                for (var x in item) if (item.hasOwnProperty(x)) delete item[x];
                for (let [key, value] of Object.entries(data)) {
                    item[key]=value;
                }
            }
        } catch(e) { }
    }

    if (item['material-version']!=LMS_MATERIAL_REVISION) {
        axios.get("html/misc/"+name+".json?r=" + LMS_MATERIAL_REVISION).then(function (resp) {
            let data = eval(resp.data);
            for (var x in item) if (item.hasOwnProperty(x)) delete item[x];
            data['material-version']=LMS_MATERIAL_REVISION;
            for (let [key, value] of Object.entries(data)) {
                item[key]=value;
            }
            setLocalStorageVal("misc-"+name, JSON.stringify(item));
            if (obj) {
               obj.$forceUpdate();
            }
            if (signal) {
                bus.$emit(signal);
            }
        }).catch(err => {
            window.console.error(err);
        });
    } else {
        if (obj) {
            obj.$forceUpdate();
        }
        if (signal) {
            bus.$emit(signal);
        }
    }
}

function initIconMap() {
    getMiscJson(playerIcons, "player-icons");
    getMiscJson(iconMap, "icon-map");

    // Get user set icons...
    let cfg = getLocalStorageVal("playerIdIconMap", undefined);
    if (cfg!=undefined) {
        playerIdIconMap = JSON.parse(cfg);
    }
    lmsCommand("", ["material-skin", "playersettings"]).then(({data}) => {
        if (data && data.result && data.result.players) {
            for (var i=0, loop=data.result.players, len=loop.length; i<len; ++i) {
                if (undefined!=loop[i].icon) {
                    playerIdIconMap[loop[i].id]=JSON.parse(loop[i].icon);
                }
                if (undefined!=loop[i].color && 'lyrion'!=loop[i].color) {
                    playerIdColorMap[loop[i].id]=loop[i].color;
                }
            }
            setLocalStorageVal("playerIdIconMap", JSON.stringify(playerIdIconMap));
            setLocalStorageVal("playerIdColorMap", JSON.stringify(playerIdColorMap));
        }
    });
}

function mapPlayerIcon(player) {
    if (undefined!=playerIdIconMap && undefined!=playerIdIconMap[player.playerid]) {
        return playerIdIconMap[player.playerid];
    }
    if (undefined!=playerIcons) {
        let model = playerIcons[player.model];
        if (undefined!=model) {
            if (undefined!=player.firmware && undefined!=model['firmware']) {
                for (let i=0, len=model['firmware'].length; i<len; ++i) {
                    if (model['firmware'][i]['ends'] && ('' + player.firmware).endsWith(model['firmware'][i]['ends'])) {
                        return model['firmware'][i];
                    }
                }
            }
            if (undefined!=player.playerid && undefined!=model['playerid']) {
                for (let i=0, len=model['playerid'].length; i<len; ++i) {
                    if (model['playerid'][i]['begins'] && ('' + player.playerid).startsWith(model['playerid'][i]['begins'])) {
                        return model['playerid'][i];
                    }
                }
            }
            if (undefined!=model['icon'] || undefined!=model['svg']) {
                return model;
            }
            if (undefined!=model[player.modelname]) {
                return model[player.modelname];
            }
        }
    }

    return {icon:"speaker"};
}

function mapPlayerColor(player) {
    let id = undefined==player.id ? player.playerid : player.id;
    if (undefined!=playerIdColorMap && undefined!=playerIdColorMap[id]) {
        return playerIdColorMap[id];
    }
    return LMS_DEFAULT_COLOR;
}

function mapIconType(item, app, type) {
    let lmsIcon = item[type];
    if (undefined==lmsIcon || (typeof lmsIcon !== 'string')) {
        return false;
    }
    if (lmsIcon.includes("MTL_icon_")) {       
        item.image=item.svg=undefined; 
        item.icon=lmsIcon.split("MTL_icon_").pop().split(".")[0];
        item.imapped=true;
        return true;
    }
    if (lmsIcon.includes("MTL_svg_")) {
        item.image=item.icon=undefined; 
        item.svg=lmsIcon.split("MTL_svg_").pop().split(".")[0];
        item.imapped=true;
        return true;
    }
    let name=lmsIcon.split('/').pop();
    if (!BAD_ICONS.has(name)) {
        if (lmsIcon.endsWith("_svg.png")) {
            item.image=item.icon=undefined;
            item.svg=lmsIcon.replace("_svg.png", ".svg").replace(/^\/+/, '');
            item.imapped=true;
            return true;
        }
        if (lmsIcon.endsWith("_svg.jpg")) {
            item.image=item.icon=undefined;
            item.svg=lmsIcon.replace("_svg.jpg", ".svg").replace(/^\/+/, '');
            item.imapped=true;
            return true;
        }
    }
    if (lmsIcon.indexOf("imageproxy/")>=0) {
        return false;
    }
    try {
        for (const [key, value] of Object.entries(iconMap["endsWith"])) {
            if (lmsIcon.endsWith(key) || lmsIcon.endsWith(key+"/image.png")) {
                let entry = undefined!=app && undefined!=value[app] ? value[app] : value;
                if (entry['icon']) {
                    item.image=item[value]=item.svg=undefined; item.icon=entry['icon'];
                    item.imapped=true;
                    return true;
                } else if (entry['svg']) {
                    item.image=item[value]=item.icon=undefined; item.svg=entry['svg'];
                    item.imapped=true;
                    return true;
                }
            }
        }
        for (const [key, value] of Object.entries(iconMap["indexOf"])) {
            if (lmsIcon.indexOf(key)>=0) {
                let entry = undefined!=app && undefined!=value[app] ? value[app] : value;
                if (entry['icon']) {
                    item.image=item[value]=item.svg=undefined; item.icon=entry['icon'];
                    item.imapped=true;
                    return true;
                } else if (entry['svg']) {
                    item.image=item[value]=item.icon=undefined; item.svg=entry['svg'];
                    item.imapped=true;
                    return true;
                }
            }
        }
    } catch(e) {
        console.error(e);
    }
    return false;
}

function mapIcon(item, app, fallback) {
    if (item.imapped) {
        return true;
    }
    if (undefined==iconMap) {
        return false;
    }
    if (undefined!=item.presetParams && undefined!=item.presetParams.favorites_url && item.presetParams.favorites_url.startsWith("db:work.title") && undefined==item.presetParams.icon) {
        item.icon=undefined;
        item.image=undefined;
        item.svg="release-work";
        return true;
    }
    if (mapIconType(item, app, "icon-id")) {
        return true;
    }
    if (mapIconType(item, app, "icon")) {
        return true;
    }
    if (mapIconType(item, app, "menuIcon")) {
        return true;
    }
    if (item.image && item.image.startsWith("html/images/") && mapIconType(item, app, "image")) {
        return true;
    }
    if (app=='lms-extras' && mapIconType(item, app, "id")) {
        return true;
    }
    if (undefined!=fallback) {
        item.icon=fallback.icon; item.svg=fallback.svg; item.image=undefined;
        item.imapped=true;
        return true;
    }
    if (item.menuIcon) {
        item.image=item.menuIcon;
        item.icon=undefined;
    } else if (item.icon) {
        if (!item.image) { // Else already set, and with the size to use
            item.image=item.icon;
        }
        item.icon=undefined;
    }
    return false;
}

function releaseTypeIcon(rel) {
    return rel==undefined
        ? {svg:"release"}
        : rel=="ALBUM"
            ? {icon:"album"}
            : rel=="COMPILATION"
                ? {svg:"album-multi"}
                : {svg:"release-"+rel.toLowerCase().replace(/[^0-9a-z]/gi, '')};
}
