/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

const NP_CARD_FRAME = 1000/60;
const NP_CARD_SPEED = 0.0175; // How quickly the card settles, per ms
const NP_CARD_MIN_DRAG = 10; // px, less is a tap
const NP_CARD_FLICK = 0.35; // px per ms
const NP_CARD_FLICK_TIME = 100; // ms before letting go that count for that
const NP_CARD_PART = 0.22; // Part of the way after which the card continues when let go of
const NP_CARD_FADE = 70; // px over which the mini-player fades
const NP_CARD_CORNER = 12; // px
const NP_CARD_CORNER_FADE = 100; // px from the top over which the corners become square
const NP_CARD_NO_DRAG = '.np-slider, .v-slider, .v-btn, .v-rating, input';
const NP_CARD_LISTENER = {passive:false, capture:true};

var npCard = undefined; // Now playing, as a card that moves over the page below it. There is only ever one
var npCardTouch = undefined; // Touch that might drag the card, or does so

function npCardAllowed(state) {
    return state.pageAnimations && undefined!=window.pageSlideCopy && !state.desktopLayout && !document.hidden && undefined!=document.documentElement.animate &&
           0==state.openDialogs.length && 0==state.visibleMenus.size &&
           (parseInt(document.documentElement.style.getPropertyValue('--mobile-npbar-height')) || 0)>0 && // Have mini-player?
           !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// The page has changed, but the now playing view still shows what it did before. Vue replaces the mini-player with the
// full view (or the other way round), so a copy of the old one is used for the other half.
function npCardPageChanged(view, page, prevPage) {
    if (undefined!=npCard) { // Moved back, or something else was opened
        let card = npCard;
        view.$nextTick(() => npCardRemove(card));
        return;
    }
    let state = view.$store.state;
    let opening = 'now-playing'==page;
    let isDrag = undefined!=npCardTouch && npCardTouch.dragging;
    if ((!opening && 'now-playing'!=prevPage) || view.info.show || !npCardAllowed(state) ||
        null==view.$el.querySelector(opening ? '.np-bar' : '.np-page') ||
        // With navigation buttons these switch at once, as they do for the other pages
        !(isDrag || MBAR_REP_NAV==state.mobileBar || view.barOpened)) {
        return;
    }

    let card = npCard = {view:view, page:page, prevPage:prevPage, oldPrevPage:state.oldPrevPage, opening:opening, copy:pageSlideCopy(view.$el),
                         noTracks:view.disableBtns, forward:!isDrag, parts:[], anims:[], height:0, start:0, pos:0};
    view.$nextTick(() => {
        if (card!=npCard) {
            return;
        }
        document.documentElement.dataset.npCard = opening ? prevPage : page; // Page below, see mobile.css
        npCardShow(card, state.nowPlayingFull && state.nowPlayingBackdrop);
        card.start = opening ? card.height : 0;
        npCardMove(card, card.start);
        if (isDrag) {
            npCardFollow();
        } else {
            // Only move once this has been drawn
            requestAnimationFrame(() => requestAnimationFrame(() => {
                if (card==npCard && 0==card.anims.length && !(undefined!=npCardTouch && npCardTouch.dragging)) {
                    npCardSettle(card, true, 0);
                }
            }));
        }
    });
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

function npCardShow(card, full) {
    let [top, bar, edge] = npCardShowCopy(card, full);
    let rect = e => e.getBoundingClientRect();
    card.elem = top;
    card.dim = document.createElement('div');
    card.dim.className = 'np-card-dim';
    card.view.$el.parentNode.insertBefore(card.dim, card.view.$el);
    card.height = rect(bar.querySelector('.np-bar')).top-edge;
    // 'pos' is the distance the card has moved down: 0 when open, 'height' when only the mini-player is left
    let corner = pos => (NP_CARD_CORNER*Math.min(1, pos/NP_CARD_CORNER_FADE))+'px ';
    // Corners are separate, as Chrome can only animate 'transform' without the main thread if 'clip-path' is not with it
    card.parts = [[top, pos => ({transform:'translateY('+pos+'px)'})],
                  [top, pos => ({clipPath:'inset('+edge+'px 0 0 0 round '+corner(pos)+corner(pos)+'0 0)'})],
                  [bar, pos => ({transform:'translateY('+(pos-card.height)+'px)', opacity:Math.max(0, 1-((card.height-pos)/NP_CARD_FADE))})],
                  [card.dim, pos => ({opacity:0.5*(1-(pos/card.height))})]];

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
        image.style.transformOrigin = (x-i.left)+'px '+(y-i.top)+'px';
        card.parts.push([image, pos => place(moveX*pos/card.height, (moveY*pos/card.height)-pos, size(pos/card.height))],
                        [small, pos => place(-moveX*(1-(pos/card.height)), (card.height-moveY)*(1-(pos/card.height)), size(pos/card.height)/scale)]);
    }
}

function npCardMove(card, pos) {
    card.pos = Math.max(0, Math.min(card.height, pos));
    card.parts.forEach(([elem, style]) => Object.assign(elem.style, style(card.pos)));
}

function npCardFollow() {
    if (undefined!=npCard && undefined!=npCardTouch) {
        npCardMove(npCard, npCard.start+npCardTouch.last[npCardTouch.last.length-1][1]-npCardTouch.y);
    }
}

// Positions, one for each frame, of a spring that starts with the speed of the finger and does not go past the end
function npCardPath(from, to, speed) {
    let dist = from-to;
    let pull = speed+(NP_CARD_SPEED*dist);
    if (dist*pull<0) {
        pull = 0;
    }
    let path = [from];
    for (let t=NP_CARD_FRAME; t<1000; t+=NP_CARD_FRAME) {
        let left = Math.exp(-NP_CARD_SPEED*t)*(dist+(pull*t));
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
    let path = npCardPath(card.pos, card.opening==forward ? 0 : card.height, speed).map(pos => Math.max(0, Math.min(card.height, pos)));
    card.forward = forward;
    card.anims = card.parts.map(([elem, style]) => elem.animate(path.map(style), {duration:(path.length-1)*NP_CARD_FRAME, fill:'both'}));
    card.anims[0].onfinish = npCardStop;
}

// End this now, wherever the card is. Returns true if it went back to where it came from.
function npCardStop() {
    npCardDrop();
    if (undefined==npCard) {
        return;
    }
    let card = npCard;
    let store = card.view.$store;
    if (store.state.page!=card.page) { // Already changed, npCardPageChanged() is about to be called
        return;
    }
    // Don't go back to now playing, or the queue, if that has become empty
    if (card.forward || ('browse'!=card.prevPage && card.view.disableBtns && !card.noTracks)) {
        npCardRemove(card);
        return !card.forward;
    }
    npCardSetPage(store, card.prevPage);
    store.state.prevPage = card.oldPrevPage;
    setLocalStorageVal('prevPage', card.oldPrevPage);
    card.view.$nextTick(() => npCardRemove(card));
    return true;
}

function npCardRemove(card) {
    if (card!=npCard) {
        return;
    }
    npCard = undefined;
    npCardDrop();
    card.anims.forEach(anim => anim.cancel());
    card.parts.forEach(([elem]) => { elem.style.transform = elem.style.transformOrigin = elem.style.opacity = elem.style.clipPath = ''; });
    card.copy.remove();
    card.dim.remove();
    card.view.$el.classList.remove('np-card', 'np-card-bar');
    // Toolbar has its own colour again. This must not fade in, as that would look like a flash
    let toolbar = document.getElementById('main-toolbar');
    toolbar.style.transition = 'none';
    delete document.documentElement.dataset.npCard;
    delete document.documentElement.dataset.npCardFull;
    getComputedStyle(toolbar).backgroundColor;
    toolbar.style.transition = '';
}

function npCardSetPage(store, page) {
    store.state.lastSetPage = undefined; // Would be ignored if this soon after the last one
    store.commit('setPage', page);
}

function npCardScrolls(elem) {
    for (; null!=elem; elem = elem.parentElement) {
        if (elem.scrollHeight>elem.clientHeight+1 && /auto|scroll/.test(getComputedStyle(elem).overflowY)) {
            return true;
        }
    }
    return false;
}

function npCardTouchStart(event) {
    let state = bus.$store.state;
    if (!state.pageAnimations || state.desktopLayout) {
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
    let pos = getTouchPos(event);
    let touch = {elem:event.target, x:pos.x, y:pos.y, last:[[event.timeStamp, pos.y]]};
    if (undefined!=npCard) {
        if (npCard.anims.length>0) { // Take hold of it
            event.stopPropagation(); // Others will not see how this touch ends
            npCardMove(npCard, new DOMMatrix(getComputedStyle(npCard.elem).transform).m42);
            npCard.start = npCard.pos;
            npCard.forward = false;
            npCard.anims.forEach(anim => anim.cancel());
            npCard.anims = [];
            touch.dragging = true;
        } else {
            return;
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
    touch.last = touch.last.filter(([time]) => event.timeStamp-time<NP_CARD_FLICK_TIME).concat([[event.timeStamp, pos.y]]);
    if (!touch.dragging) {
        let [diffX, diffY] = [pos.x-touch.x, pos.y-touch.y];
        if (Math.abs(diffX)<NP_CARD_MIN_DRAG && Math.abs(diffY)<NP_CARD_MIN_DRAG) {
            return;
        }
        let store = bus.$store;
        let onBar = null!=touch.elem.closest('.np-bar');
        npCardDrop();
        if (Math.abs(diffX)>=Math.abs(diffY) || onBar!=(diffY<0) || !event.cancelable || !npCardAllowed(store.state) ||
            (!onBar && null==touch.elem.closest('.np-page, .mobile-np-view-controls')) || null!=touch.elem.closest(NP_CARD_NO_DRAG) ||
            npCardScrolls(touch.elem) || (store.state.swipeVolume && !onBar && touch.elem.classList.contains('np-cover'))) {
            return;
        }
        // Others will not see how this touch ends
        touch.elem.dispatchEvent(new Event('touchcancel', {bubbles:true}));
        app.touch = undefined;
        touch.dragging = true;
        touch.y += onBar ? -NP_CARD_MIN_DRAG : NP_CARD_MIN_DRAG;
        npCardListen(touch);
        npCardSetPage(store, onBar ? 'now-playing' : 'queue'==store.state.prevPage ? 'queue' : 'browse');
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
    npCardLetGo('touchend'==event.type, last[0]>first[0] ? (last[1]-first[1])/(last[0]-first[0]) : 0);
}

function npCardLetGo(canContinue, speed) {
    npCardDrop();
    if (undefined!=npCard) {
        let part = npCard.opening ? 1-(npCard.pos/npCard.height) : npCard.pos/npCard.height;
        let onwards = npCard.opening ? -speed : speed;
        npCardSettle(npCard, canContinue && (onwards>NP_CARD_FLICK || (onwards>-0.2 && part>NP_CARD_PART)), speed);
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
