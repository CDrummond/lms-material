/**
 * LMS-Material
 *
 * Copyright (c) 2018-2027 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

const PAGE_ZOOM_CORNER = 16; // px, largest radius whilst it grows
const PAGE_ZOOM_CLOSE = 0.83; // Part of the time of opening that closing takes
const PAGE_ZOOM_BELOW = 0.03; // How much smaller the page below gets
const PAGE_ZOOM_COVER = '.image-grid-item > img.image-grid-item-img:not(.circular):not(.radio-img)';

var pageZoomClick = undefined; // The last item that was clicked, if it has a cover
var pageZoomFroms = []; // Covers that pages have been opened from, by the level these are on
var pageZoomLeft = undefined; // Where the last one was, if it has just been stopped

// Called by browseClick(), if this opens a page
function pageZoomClicked(item, event) {
    let elem = event && event.currentTarget ? event.currentTarget.querySelector(PAGE_ZOOM_COVER) : null;
    pageZoomClick = null==elem ? undefined : {image:item.image, elem:elem, src:elem.src};
}

// Returns what is needed to find the cover that the current page is opened from. Undefined if there is none.
function pageZoomFrom(view) {
    let click = pageZoomClick;
    pageZoomClick = undefined;
    // Other image? Then this is opened from e.g. a menu, and not by that click
    return undefined!=click && view.current && view.current.image==click.image && click.elem.naturalWidth>0
            ? {src:click.src, rect:click.elem.getBoundingClientRect()} : undefined;
}

// Nearest to where it was, as others might have the same image. Undefined if (almost) nothing of it can be seen.
function pageZoomFind(page, from) {
    let list = page.querySelector('.lms-list').getBoundingClientRect();
    let dist = r => Math.abs(r.left-from.rect.left)+Math.abs(r.top-from.rect.top);
    let found = Array.from(page.querySelectorAll(PAGE_ZOOM_COVER)).filter(elem => elem.src==from.src)
                     .map(elem => ({elem:elem, rect:elem.getBoundingClientRect()})).sort((a, b) => dist(a.rect)-dist(b.rect))[0];
    if (undefined==found) {
        return undefined;
    }
    let [x, y] = [found.rect.left+(found.rect.width/2), found.rect.top+(found.rect.height/2)];
    return x>0 && x<page.offsetWidth && y>list.top && y<list.bottom ? found : undefined;
}

// The page on top is a card, which is as wide as the cover (part 0) or the whole page (part 1). An image of the cover is on it.
// Returns false if that is not loaded. 'found' is from pageZoomFind(), or pageZoomLeft for one that turns round halfway.
function pageZoomShow(slide, back, from, found) {
    let [card, below] = back ? [slide.copy, slide.page] : [slide.page, slide.copy];
    let top = document.getElementById('main-toolbar').getBoundingClientRect().bottom;
    let bottom = card.querySelector('.lms-list').getBoundingClientRect().bottom;
    let [rect, width] = [found.rect, card.offsetWidth];
    let radius = parseFloat(found.radius || getComputedStyle(found.elem).borderTopLeftRadius) || 0;
    let loading = found.elem.loading;
    found.elem.loading = 'eager'; // See pageSlideCopy()
    let cover = found.elem.cloneNode();
    found.elem.loading = loading;
    if (back && 0==found.elem.naturalWidth && 0==cover.naturalWidth) { // Either might be loaded later, that depends on the browser
        return false;
    }
    cover.decoding = 'sync';
    cover.className = 'page-zoom-cover';
    Object.assign(cover.style, {left:rect.left+'px', top:rect.top+'px', width:rect.width+'px', height:rect.height+'px', borderRadius:radius+'px'});

    let between = (a, b, part) => a+((b-a)*part);
    let scale = part => between(rect.width, width, part)/width;
    // Top left corner of the card, for something that has (x, y) there
    let place = (part, x, y, scale) => 'translate('+(between(rect.left, 0, part)-x)+'px,'+(between(rect.top, top, part)-y)+'px) scale('+scale+')';
    let clip = part => {
        let height = between(width*rect.height/rect.width, bottom-top, part);
        let corner = Math.min(radius*scale(part)*width/rect.width, PAGE_ZOOM_CORNER)*Math.min(1, (1-part)*20)/scale(part);
        return 'inset('+top+'px 0 '+(window.innerHeight-top-height)+'px 0 round '+corner+'px)';
    };
    slide.zoom = {cover:cover, rect:rect, radius:radius, from:from, dist:width-rect.width, start:undefined!=found.part ? found.part : back ? 1 : 0, parts:[
        [card, part => ({transform:place(part, 0, top*scale(part), scale(part)), opacity:Math.min(1, part/(back ? 0.6 : 0.4))})],
        [card, part => ({clipPath:clip(part)})],
        [cover, part => ({transform:place(part, rect.left, rect.top, scale(part)*width/rect.width),
                          opacity:back ? Math.min(1, (1-part)/0.4) : Math.max(0, 1-(part/0.5))})],
        [below, part => ({transform:'translate('+(50*PAGE_ZOOM_BELOW*part)+'%,'+(50*PAGE_ZOOM_BELOW*part)+'%) scale('+(1-(PAGE_ZOOM_BELOW*part))+')', filter:'brightness('+(1-(0.3*part))+')'})]]};
    card.parentNode.appendChild(cover);
    card.parentNode.classList.add('page-zoom');
    return true;
}

// To be called instead of moving the pages sideways. Returns false if that has to be done.
function pageZoomStart(slide, back, from) {
    // nowplaying-card.js might not be loaded yet
    if (undefined==from || undefined==window.npCardPath || (!pageSlideView.$store.state.desktopLayout && window.innerWidth>window.innerHeight)) {
        return false;
    }
    let onfinish = slide.anims[0].onfinish;
    slide.anims.forEach(anim => anim.cancel()); // Have not moved yet, but the page below is not at its place
    let found = pageZoomFind(back ? slide.page : slide.copy, from);
    if (undefined==slide.zoom && (undefined==found || !pageZoomShow(slide, back, from, found))) {
        return false;
    }
    let zoom = slide.zoom;
    if (undefined!=found) {
        zoom.elem = found.elem;
        zoom.elem.style.visibility = 'hidden'; // As it is the one that moves
    }
    zoom.frame = NP_CARD_FRAME*(back ? PAGE_ZOOM_CLOSE : 1);
    zoom.path = npCardPath(zoom.start*zoom.dist, back ? 0 : zoom.dist, 0, NP_CARD_PAGE_SPEED).map(pos => pos/zoom.dist);
    slide.anims = [];
    zoom.parts.forEach(([elem, style]) => slide.anims.push(elem.animate(zoom.path.map(style), {duration:(zoom.path.length-1)*zoom.frame, fill:'both'})));
    slide.anims[0].onfinish = onfinish;
    return true;
}

// Back was used before the page had opened: from there it goes back at once
function pageZoomTurn(slide, back, from) {
    let left = pageZoomLeft;
    if (back && undefined!=left && left.from==from && pageZoomShow(slide, true, from, left)) {
        slide.anims.forEach(anim => anim.cancel());
        slide.zoom.parts.forEach(([elem, style]) => Object.assign(elem.style, style(left.part)));
    }
}

function pageZoomStop(slide) {
    let zoom = slide.zoom;
    if (undefined==zoom) {
        return;
    }
    if (undefined!=zoom.path && slide.anims.length>0) {
        let frame = Math.ceil((slide.anims[0].currentTime || 0)/zoom.frame);
        pageZoomLeft = {part:zoom.path[Math.min(frame, zoom.path.length-1)], from:zoom.from, elem:zoom.cover, rect:zoom.rect, radius:zoom.radius};
        requestAnimationFrame(() => { pageZoomLeft = undefined; });
    }
    zoom.cover.remove();
    if (undefined!=zoom.elem) {
        zoom.elem.style.visibility = '';
    }
    slide.page.style.transform = slide.page.style.filter = slide.page.style.opacity = slide.page.style.clipPath = '';
    slide.page.parentNode.classList.remove('page-zoom');
}
