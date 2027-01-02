/**
 * LMS-Material
 *
 * Copyright (c) 2018-2027 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

const NP_CARD_FRAME = 1000/60;
const NP_CARD_SPEED = 0.0205; // How quickly the card settles, per ms
const NP_CARD_PAGE_SPEED = 0.0175; // As above, for pages that move sideways
const NP_CARD_DIM = 0.25; // How dark the page below gets
const NP_CARD_MIN_DRAG = 10; // px, less is a tap
const NP_CARD_FLICK = 0.35; // px per ms
const NP_CARD_FLICK_TIME = 100; // ms before letting go that count for that
const NP_CARD_PART = 0.22; // Part of the way after which the card continues when let go of
const NP_CARD_FADE = 70; // px over which the mini-player fades
const NP_CARD_CORNER = 12; // px
const NP_CARD_CORNER_FADE = 100; // px from the top over which the corners become square
const NP_CARD_NO_DRAG = '.np-slider, .v-slider, .v-btn, .v-rating, input';
const NP_CARD_TABS = ['browse', 'now-playing', 'queue']; // Order of the navigation buttons
const NP_CARD_PAGE_PART = 0.33; // As above, for pages that move sideways
const NP_CARD_EDGE = 50; // px from the left where a swipe goes back in browse
const NP_CARD_HOLD = 250; // ms after which list items are dragged instead. Same as holdToDrag in index.html
const NP_CARD_LISTENER = {passive:false, capture:true};

var npCard = undefined; // Now playing, as a card that moves over the page below it. There is only ever one
var npCardTouch = undefined; // Touch that might drag the card, or does so
var npCardTab = false; // Has a navigation button changed the page?

function npCardAllowed(state, dir) {
    return state.animations && undefined!=window.pageSlideCopy && !document.hidden && undefined!=document.documentElement.animate &&
           0==state.openDialogs.length && 0==state.visibleMenus.size &&
           (dir || state.desktopLayout || (parseInt(document.documentElement.style.getPropertyValue('--mobile-npbar-height')) || 0)>0) && // Have mini-player?
           !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The page has changed, but the now playing view still shows what it did before. Vue replaces the mini-player with the
// full view (or the other way round), so a copy of the old one is used for the other half.
function npCardPageChanged(view, page, prevPage) {
    let isTab = npCardTab;
    npCardTab = false;
    if (undefined!=npCard && undefined!=npCard.end) {
        npCardStop();
    }
    if (undefined!=npCard) { // Moved back, or something else was opened
        let card = npCard;
        view.$nextTick(() => npCardRemove(card));
        return;
    }
    let state = view.$store.state;
    let opening = 'now-playing'==page;
    let isDrag = undefined!=npCardTouch && npCardTouch.dragging;
    // -1 if the pages move to the left, 1 to the right, 0 for the card
    let dir = isDrag ? npCardTouch.dir : !isTab ? 0 : NP_CARD_TABS.indexOf(page)>NP_CARD_TABS.indexOf(prevPage) ? -1 : 1;
    let hasNp = opening || 'now-playing'==prevPage;
    if (state.desktopLayout || view.info.show || !npCardAllowed(state, dir) || (!dir && (!hasNp ||
        null==view.$el.querySelector(opening ? '.np-bar' : '.np-page') ||
        // With navigation buttons it is only a card if opened from the mini-player
        !(isDrag || MBAR_REP_NAV==state.mobileBar || view.barOpened)))) {
        return;
    }

    npCardStart({view:view, page:page, prevPage:prevPage, oldPrevPage:state.oldPrevPage, opening:opening, dir:dir,
                 noTracks:view.disableBtns, forward:!isDrag, parts:[], anims:[], height:0, pos:0}, isDrag, hasNp);
}

// Desktop layout: about to be expanded from the bottom bar, or to go back into that
function npCardExpanded(view, opening) {
    let pos = undefined;
    if (undefined!=npCard) { // Has not settled yet, so turn round from where it is
        if (undefined!=npCard.elem) {
            pos = npCard.anims.length>0 ? new DOMMatrix(getComputedStyle(npCard.elem).transform).m42 : npCard.pos;
        }
        npCardRemove(npCard);
        if (undefined==pos) {
            return;
        }
    }
    let state = view.$store.state;
    if (!state.desktopLayout || view.info.show || !npCardAllowed(state) || window.innerHeight<LMS_MIN_NP_LARGE_INFO_HEIGHT ||
        null==view.$el.querySelector(opening ? '.np-bar' : '.np-page')) {
        return;
    }
    pageSlideStop();
    // Browse and queue change at once when expanded, so a copy of these is shown until the card covers them
    npCardStart({view:view, page:state.page, prevPage:state.page, opening:opening, dir:0,
                 forward:true, parts:[], anims:[], height:0, start:pos, pos:0}, false, true, opening);
}

function npCardStart(card, isDrag, hasNp, hasBelow) {
    let remove = () => npCardRemove(card);
    npCard = card;
    pageSlideTry(() => {
        card.copy = hasNp ? pageSlideCopy(card.view.$el) : undefined;
        card.below = hasBelow ? pageSlideCopy(document.querySelector('.lms-splitter')) : undefined;
    }, remove);
    card.view.$nextTick(() => {
        if (card==npCard) {
            pageSlideTry(() => npCardBegin(card, isDrag), remove);
        }
    });
}

function npCardBegin(card, isDrag) {
    let state = card.view.$store.state;
    document.documentElement.dataset.npCard = 'now-playing'==card.prevPage ? card.page : card.prevPage; // Page below, see mobile.css
    (card.dir ? npCardShowPages : npCardShow)(card, state.nowPlayingFull && state.nowPlayingBackdrop);
    if (undefined!=card.below) {
        npCardShowBelow(card);
    }
    if (undefined==card.start) {
        card.start = card.opening ? card.height : 0;
    }
    npCardMove(card, card.start);
    if (isDrag) {
        npCardFollow();
    } else {
        // Only move once this has been drawn
        requestAnimationFrame(() => requestAnimationFrame(() => pageSlideTry(() => {
            if (card==npCard && 0==card.anims.length && !(undefined!=npCardTouch && npCardTouch.dragging)) {
                npCardSettle(card, true, 0);
            }
        }, npCardStop)));
    }
}

function npCardShowBelow(card) {
    let pages = document.querySelector('.lms-splitter');
    let rect = pages.getBoundingClientRect();
    card.below.classList.add('np-card-below');
    Object.assign(card.below.style, {top:rect.top+'px', height:rect.height+'px'});
    pages.parentNode.insertBefore(card.below, pages.nextSibling);
    pageSlideScroll(card.below);
    pages.style.visibility = 'hidden';
}

// Returns the full view, the one with the mini-player, and where the top of the card is when open
function npCardShowCopy(card, full) {
    let elem = card.view.$el;
    let [top, bar] = card.opening ? [elem, card.copy] : [card.copy, elem];
    elem.parentNode.appendChild(card.copy); // After the real one, so that getElementById() still finds that
    pageSlideScroll(card.copy);
    card.copy.querySelectorAll('[id]').forEach(e => {
        if (e!=document.getElementById(e.id)) {
            e.removeAttribute('id');
        }
    });
    if (full) {
        document.documentElement.dataset.npCardFull = true;
        if (!card.opening) { // Set for the whole app, but only whilst now playing is the current page
            card.copy.classList.add('np-full');
            if (null!=elem.closest('.theme--light')) {
                card.copy.classList.add('theme--light');
            }
        }
    }
    top.classList.add('np-card');
    bar.classList.add('np-card-bar');
    return [top, bar, full ? 0 : document.getElementById('main-toolbar').getBoundingClientRect().bottom];
}

// Has to move by whole pixels of the screen. If not then the browser draws it between these, and it jumps once settled.
function npCardPixels(dist) {
    return Math.round(dist*window.devicePixelRatio)/window.devicePixelRatio;
}

function npCardShow(card, full) {
    let [top, bar, edge] = npCardShowCopy(card, full);
    let rect = e => e.getBoundingClientRect();
    card.elem = top;
    card.dim = document.createElement('div');
    card.dim.className = 'np-card-dim';
    card.view.$el.parentNode.insertBefore(card.dim, card.view.$el);
    card.height = npCardPixels(rect(bar.querySelector('.np-bar')).top-edge);
    // 'pos' is the distance the card has moved down: 0 when open, 'height' when only the mini-player is left
    let corner = pos => (NP_CARD_CORNER*Math.min(1, pos/NP_CARD_CORNER_FADE))+'px ';
    // Corners are separate, as Chrome can only animate 'transform' without the main thread if 'clip-path' is not with it
    card.parts = [[top, pos => ({transform:'translateY('+pos+'px)'})],
                  [top, pos => ({clipPath:'inset('+edge+'px 0 0 0 round '+corner(pos)+corner(pos)+'0 0)'})],
                  [bar, pos => ({transform:'translateY('+(pos-card.height)+'px)', opacity:Math.max(0, 1-((card.height-pos)/NP_CARD_FADE))})],
                  [card.dim, pos => ({opacity:NP_CARD_DIM*(1-(pos/card.height))})]];

    // Cover grows from its place in the mini-player to that in the full view. Both have one, these stay on top of each other.
    let image = top.querySelector('.np-image, .np-image-landscape');
    let small = bar.querySelector('.np-bar-image .np-cover');
    if (null!=image && null!=small && 'visible'==getComputedStyle(small).visibility) {
        let [i, from, to] = [rect(image), rect(small), rect(image.querySelector('.np-cover'))];
        let [x, y] = [to.left+(to.width/2), to.top+(to.height/2)];
        let [moveX, moveY] = [from.left+(from.width/2)-x, from.top+(from.height/2)-y];
        let scale = Math.min(from.width/to.width, from.height/to.height);
        let place = (x, y, scale) => ({transform:'translate('+x+'px,'+y+'px) scale('+scale+')'});
        let size = part => 1-((1-scale)*part);
        card.parts.push([image, pos => place(moveX*pos/card.height, (moveY*pos/card.height)-pos, size(pos/card.height))],
                        [small, pos => place(-moveX*(1-(pos/card.height)), (card.height-moveY)*(1-(pos/card.height)), size(pos/card.height)/scale)]);
        image.style.transformOrigin = (x-i.left)+'px '+(y-i.top)+'px';
    }
}

// Both pages move sideways, next to each other. The mini-player belongs to browse and queue, so it only moves if now
// playing is the other page.
function npCardShowPages(card, full) {
    let width = card.height = npCardPixels(window.innerWidth);
    let [top, bar, edge] = undefined==card.copy ? [] : npCardShowCopy(card, full);
    let parts = (page, start) => ('now-playing'==page ? [top] : [document.getElementById(page+'-view'), bar]).filter(elem => undefined!=elem).map(elem =>
        [elem, pos => ({transform:'translateX('+(start+(card.dir*(card.opening ? width-pos : pos)))+'px)'})]);
    document.documentElement.dataset.npCardPages = true;
    card.parts = parts(card.prevPage, 0).concat(parts(card.page, -card.dir*width));
    if (undefined!=top) {
        top.style.clipPath = 'inset('+edge+'px 0 0 0)';
    }
}

function npCardMove(card, pos) {
    card.pos = Math.max(0, Math.min(card.height, pos));
    card.parts.forEach(([elem, style]) => Object.assign(elem.style, style(card.pos)));
}

// How far the finger has moved the card
function npCardDist(touch, from, to) {
    return touch.dir ? (to.x-from.x)*(npCard.opening ? -touch.dir : touch.dir) : to.y-from.y;
}

function npCardFollow() {
    if (undefined!=npCard && undefined!=npCardTouch) {
        npCardMove(npCard, npCard.start+npCardDist(npCardTouch, npCardTouch, npCardTouch.last[npCardTouch.last.length-1][1]));
    }
}

// Positions, one for each frame, of a spring that starts with the speed of the finger and does not go past the end
function npCardPath(from, to, speed, rate) {
    let dist = from-to;
    let pull = speed+(rate*dist);
    if (dist*pull<0) {
        pull = 0;
    }
    let path = [from];
    for (let t=NP_CARD_FRAME; t<1000; t+=NP_CARD_FRAME) {
        let left = Math.exp(-rate*t)*(dist+(pull*t));
        if (Math.abs(left)<0.5) {
            break;
        }
        path.push(to+left);
    }
    path.push(to);
    return path;
}

// Move to where the page change leads to (forward), or back to where it came from
function npCardSettle(card, forward, speed) {
    card.forward = forward;
    card.anims = [];
    pageSlideTry(() => {
        let path = npCardPath(card.pos, card.opening==forward ? 0 : card.height, speed, card.dir ? NP_CARD_PAGE_SPEED : NP_CARD_SPEED).map(pos => Math.max(0, Math.min(card.height, pos)));
        card.parts.forEach(([elem, style]) => card.anims.push(elem.animate(path.map(style), {duration:(path.length-1)*NP_CARD_FRAME, fill:'both'})));
        card.anims[0].onfinish = npCardStop;
    }, npCardStop);
}

// End this now, wherever the card is
function npCardStop() {
    npCardDrop();
    if (undefined==npCard) {
        return;
    }
    let card = npCard;
    if (undefined!=card.end) { // Going back in browse, see pageBackStart()
        npCard = undefined;
        npCardMove(card, card.forward ? card.height : 0);
        card.end(card.forward);
        pageSlideTry(() => card.anims.forEach(anim => anim.cancel()), () => {});
        return;
    }
    let store = card.view.$store;
    if (store.state.page!=card.page) { // Already changed, npCardPageChanged() is about to be called
        return;
    }
    // Don't go back to now playing, or the queue, if that has become empty
    if (card.forward || ('browse'!=card.prevPage && card.view.disableBtns && !card.noTracks)) {
        npCardRemove(card);
        return;
    }
    npCardSetPage(store, card.prevPage);
    store.state.lastSetPage = undefined; // As going back might change it again now
    store.state.prevPage = card.oldPrevPage;
    setLocalStorageVal('prevPage', card.oldPrevPage);
    card.view.$nextTick(() => npCardRemove(card));
}

function npCardRemove(card) {
    if (card!=npCard) {
        return;
    }
    npCard = undefined;
    if (undefined!=npCardTouch && npCardTouch.dragging) { // Not one that has just started
        npCardDrop();
    }
    card.parts.forEach(([elem]) => { elem.style.transform = elem.style.transformOrigin = elem.style.opacity = elem.style.clipPath = ''; });
    if (undefined!=card.below) {
        document.querySelector('.lms-splitter').style.visibility = '';
    }
    [card.copy, card.dim, card.below].forEach(elem => undefined!=elem && elem.remove());
    card.view.$el.classList.remove('np-card', 'np-card-bar');
    // Toolbar has its own colour again. This must not fade in, as that would look like a flash
    let toolbar = document.getElementById('main-toolbar');
    toolbar.style.transition = 'none';
    delete document.documentElement.dataset.npCard;
    delete document.documentElement.dataset.npCardFull;
    delete document.documentElement.dataset.npCardPages;
    getComputedStyle(toolbar).backgroundColor;
    toolbar.style.transition = '';
    pageSlideTry(() => card.anims.forEach(anim => anim.cancel()), () => {});
}

function npCardSetPage(store, page) {
    store.state.lastSetPage = undefined; // Would be ignored if this soon after the last one
    store.commit('setPage', page);
}

// Returns what would be scrolled by a touch on this element
function npCardScrolls(elem, sideways) {
    for (; null!=elem; elem = elem.parentElement) {
        if (sideways ? elem.scrollWidth>elem.clientWidth+1 && /auto|scroll/.test(getComputedStyle(elem).overflowX)
                     : elem.scrollHeight>elem.clientHeight+1 && /auto|scroll/.test(getComputedStyle(elem).overflowY)) {
            return elem;
        }
    }
    return undefined;
}

function npCardTouchStart(event) {
    let state = bus.$store.state;
    if (!state.animations || (state.desktopLayout && (!IS_IOS || (undefined!=npCard && !npCard.dir)))) {
        return;
    }
    if (undefined!=npCardTouch && npCardTouch.dragging) { // Second finger
        event.stopPropagation();
        npCardLetGo(false, 0);
        return;
    }
    npCardDrop();
    if (1!=event.touches.length) {
        return;
    }
    // Others have not seen how the last one ended, e.g. on a navigation button. They would take both as one swipe.
    if (undefined!=app.touch) {
        event.target.dispatchEvent(new Event('touchcancel', {bubbles:true}));
        app.touch = undefined;
    }
    let pos = getTouchPos(event);
    let touch = {elem:event.target, x:pos.x, y:pos.y, time:event.timeStamp, last:[[event.timeStamp, pos]],
                 nav:null!=event.target.closest('#nav-bar')};
    if (undefined!=npCard) {
        if (0==npCard.anims.length) {
            return;
        }
        if (!touch.nav) { // As its buttons have a long press
            event.stopPropagation(); // Others will not see how this touch ends
        }
        if (npCard.dir || touch.nav) { // Pages can be swiped, or changed, again before they have settled
            npCardStop();
            touch.again = true;
        } else { // Take hold of it
            npCardMove(npCard, new DOMMatrix(getComputedStyle(npCard.elem).transform).m42);
            npCard.start = npCard.pos;
            npCard.anims.forEach(anim => anim.cancel());
            npCard.anims = [];
            touch.dragging = true;
        }
    }
    npCardListen(touch);
}

// Not on the document, as Vue removes the element when the page changes
function npCardListen(touch) {
    npCardTouch = touch;
    touch.elem.addEventListener('touchmove', npCardTouchMove, NP_CARD_LISTENER);
    touch.elem.addEventListener('touchend', npCardTouchEnd, NP_CARD_LISTENER);
    touch.elem.addEventListener('touchcancel', npCardTouchEnd, NP_CARD_LISTENER);
}

function npCardTouchMove(event) {
    let touch = npCardTouch;
    let pos = getTouchPos(event);
    touch.last = touch.last.filter(([time]) => event.timeStamp-time<NP_CARD_FLICK_TIME).concat([[event.timeStamp, pos]]);
    if (!touch.dragging) {
        let [diffX, diffY] = [pos.x-touch.x, pos.y-touch.y];
        if (Math.abs(diffX)<NP_CARD_MIN_DRAG && Math.abs(diffY)<NP_CARD_MIN_DRAG) {
            return;
        }
        let store = bus.$store;
        let dir = Math.abs(diffX)>1.3*Math.abs(diffY) ? (diffX<0 ? -1 : 1) : 0;
        let back = dir>0 && !touch.nav && touch.x<=NP_CARD_EDGE && pageBackAllowed();
        if (back) {
            pageSlideStop();
        }
        let elem = touch.again || back ? document.elementFromPoint(touch.x, touch.y) : touch.elem; // Started on what catches touches?
        let onBar = null!=elem.closest('.np-bar');
        let isCover = elem.classList.contains('np-cover');
        let page = dir ? app.swipePage(dir<0 ? 'left' : 'right') : onBar ? 'now-playing' : 'queue'==store.state.prevPage ? 'queue' : 'browse';
        let scrolls = npCardScrolls(elem, dir);
        npCardDrop();
        if (!event.cancelable || (!back && (store.state.desktopLayout || page==store.state.page)) || !npCardAllowed(store.state, dir) || (!touch.nav && null!=elem.closest(NP_CARD_NO_DRAG)) ||
            (undefined!=scrolls && (!back || scrolls.scrollLeft>0)) ||
            (dir ? (!back && !app.canSwipeFrom(touch)) || (store.state.swipeChangeTrack && isCover) ||
                   (event.timeStamp-touch.time>=NP_CARD_HOLD && null!=elem.closest('[draggable=true]'))
                 : Math.abs(diffX)>=Math.abs(diffY) || onBar!=(diffY<0) || (!onBar && null==elem.closest('.np-page, .mobile-np-view-controls')) ||
                   (store.state.swipeVolume && isCover && !onBar))) {
            return;
        }
        if (undefined!=touch.elem.longpress) {
            touch.elem.longpress.moved = true; // Not a tap
        }
        // Others will not see how this touch ends
        touch.elem.dispatchEvent(new Event('touchcancel', {bubbles:true}));
        app.touch = undefined;
        touch.dragging = true;
        touch.dir = dir;
        touch.x += dir*NP_CARD_MIN_DRAG;
        touch.y += onBar ? -NP_CARD_MIN_DRAG : NP_CARD_MIN_DRAG;
        npCardListen(touch);
        if (back) {
            touch.back = true;
            npCard = pageBackStart();
        } else {
            npCardSetPage(store, page);
        }
    }
    if (event.cancelable) {
        event.preventDefault(); // Also no click, if this is the end
    }
    event.stopPropagation();
    npCardFollow();
}

function npCardTouchEnd(event) {
    let touch = npCardTouch;
    if (!touch.dragging) { // Just a tap
        npCardDrop();
        return;
    }
    npCardTouchMove(event);
    let [first, last] = [touch.last[0], touch.last[touch.last.length-1]];
    if (touch.back && undefined==npCard && 'touchend'==event.type && last[1].x-touch.x>NP_CARD_PAGE_PART*window.innerWidth) {
        pageSlideView.goBack(); // It is not known what the previous page looks like, so nothing has followed the finger
    }
    npCardLetGo('touchend'==event.type, undefined!=npCard && last[0]>first[0] ? npCardDist(touch, first[1], last[1])/(last[0]-first[0]) : 0);
}

function npCardLetGo(canContinue, speed) {
    npCardDrop();
    if (undefined!=npCard) {
        let part = npCard.opening ? 1-(npCard.pos/npCard.height) : npCard.pos/npCard.height;
        let onwards = npCard.opening ? -speed : speed;
        // If cancelled then it goes to where it did before it was taken hold of
        npCardSettle(npCard, canContinue ? onwards>NP_CARD_FLICK || (onwards>-0.2 && part>(npCard.dir ? NP_CARD_PAGE_PART : NP_CARD_PART)) : npCard.forward, speed);
    }
}

function npCardDrop() {
    if (undefined!=npCardTouch) {
        npCardTouch.elem.removeEventListener('touchmove', npCardTouchMove, NP_CARD_LISTENER);
        npCardTouch.elem.removeEventListener('touchend', npCardTouchEnd, NP_CARD_LISTENER);
        npCardTouch.elem.removeEventListener('touchcancel', npCardTouchEnd, NP_CARD_LISTENER);
        npCardTouch = undefined;
    }
}

document.addEventListener('touchstart', npCardTouchStart, {passive:true, capture:true});
document.addEventListener('visibilitychange', npCardStop);
bus.$on(['layoutChanged', 'windowWidthChanged', 'windowHeightChanged', 'playerChanged', 'menuOpen', 'dlg.open'], npCardStop);
