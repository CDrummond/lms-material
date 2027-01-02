/**
 * LMS-Material
 *
 * Copyright (c) 2018-2027 Craig Drummond <craig.p.drummond@gmail.com>
 * MIT license.
 */
'use strict';

const PAGE_SLIDE_TIMING = {duration:450, easing:'cubic-bezier(0.3, 0.4, 0.1, 1)', fill:'both'};
// The page on top moves by its full width, the one below it by less and gets darker
const PAGE_SLIDE_TOP = [{transform:'translateX(0)'}, {transform:'translateX(100%)'}];
const PAGE_SLIDE_BELOW = [{transform:'translateX(-28%)', filter:'brightness(0.7)'}, {transform:'translateX(0)', filter:'brightness(1)'}];
// Set for the whole document, but belong to the page that is shown
const PAGE_SLIDE_PROPERTIES = ['--subtoolbar-image-url', '--image-grid-factor'];
// ms. Most pages are only opened once their contents are here, however long that takes. This is for those opened before that.
const PAGE_SLIDE_MAX_WAIT = 300;
// Browsers on iOS have their own swipe from the edge. Apps might not, those with the handler that emitNative() uses are taken to have none.
const PAGE_BACK_SWIPE = !IS_IOS || undefined!=(window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.mskNative);
const PAGE_BACK_COPIES = 8; // Levels to go back for which a copy is kept
const PAGE_SLIDE_SCROLLABLE = '.lms-list, .grid-scroll, #np-track-info';

var pageSlide = undefined; // The current slide, there is only ever one
var pageSlideLateReq = undefined; // Request for a page to open from home, which is shown already as it takes too long
var pageSlideView = undefined; // Browse
var pageBackCopies = []; // Copies of the previous pages, by their level. Shown whilst swiping back
var pageSlideNewPage = false; // Another main page (browse, queue, etc.) has been opened, and is not drawn yet

function pageSlideAllowed(state, page) {
    return (state.desktopLayout || ('browse'==state.page && !pageSlideNewPage)) && !document.hidden && undefined!=page.animate &&
           !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// If this fails then 'stop' is to show the page as it is at the end. The interface has to work without animations.
function pageSlideTry(func, stop) {
    try {
        func();
    } catch (e) {
        console.error(e);
        stop();
    }
}

// Browse has new contents, but still shows the previous ones. All that happens at once is a single change here,
// e.g. "go home, and open an album from there".
function pageSlideBrowse(view, prevDepth) {
    let depth = view.history.length;
    pageSlideView = view;
    if (depth==prevDepth) {
        return;
    }
    pageBackCopies.length = Math.min(depth, prevDepth);
    if (undefined!=pageSlide && pageSlide.swiped) { // Is what the user sees already
        pageSlide.swiped = false;
        return;
    }
    let back = depth<prevDepth;
    let from = depth==prevDepth-1 ? pageZoomFroms[depth] : undefined;
    pageZoomFroms.length = Math.min(depth, prevDepth);
    // Search has a field with the focus, so that page must not move
    let isSearch = back ? null!=document.getElementById('browse-search-field') : (view.current && SEARCH_ID==view.current.id);
    let desktop = view.$store.state.desktopLayout;
    // Opened from e.g. the queue, and not from what browse showed before
    let fromOther = !desktop && !back && view.prevPage && 'browse'!=view.prevPage;
    // Below now playing, or that is moving
    let isBelow = desktop && (view.nowPlayingExpanded || view.maiShown || undefined!=window.npCard);
    // Home was only shown whilst waiting for this page
    let isLate = !back && undefined!=pageSlideLateReq && view.reqId==pageSlideLateReq;
    pageSlideLateReq = undefined;
    // Without contents yet, or home whilst something is opened from there. Not for others, they are shown and then refreshed.
    let isLoading = () => undefined!=view.fetchingItem && (!back || 0==depth);
    if (isSearch || fromOther || isBelow || isLate || (window.event && window.event.hasUAVisualTransition) || (0==depth && view.homeTimeout) || !pageSlideAllowed(view.$store.state, view.pageElement)) {
        pageSlideStop();
        return;
    }
    if (!back) {
        from = pageZoomFroms[prevDepth] = pageZoomFrom(view);
    }
    let isCopied = undefined!=pageSlide && !pageSlide.started;
    pageSlideTry(() => pageSlideStart(view.pageElement, back, isLoading, () => { pageSlideLateReq = 0==depth ? view.reqId : undefined; }, from), pageSlideStop);
    if (PAGE_BACK_SWIPE && (!desktop || IS_IOS) && !back && !isCopied && undefined!=pageSlide) {
        pageBackCopies[prevDepth] = pageSlide.copy;
        pageSlide.copy.look = pageBackLook(view, view.history[prevDepth].items);
        delete pageBackCopies[prevDepth-PAGE_BACK_COPIES];
    }
}

// A copy can only be used if this is still the same
function pageBackLook(view, items) {
    let state = view.$store.state;
    return JSON.stringify([window.innerWidth, state.darkUi, state.gridPerView || view.grid.use, items.map(i => [i.id, i.title, i.subtitle, i.image])]);
}

// Not on home, as this opens the player drawer there. And not whilst something is selected, moved, or typed.
function pageBackAllowed() {
    let view = pageSlideView;
    return PAGE_BACK_SWIPE && undefined!=view && view.history.length>0 && 0==view.selection.size && !view.dragActive && window.getSelection().isCollapsed &&
           !document.activeElement.matches('input, textarea') &&
           (view.$store.state.desktopLayout ? !view.nowPlayingExpanded && !view.maiShown && !view.unpinnedQueueVisible : 'browse'==view.$store.state.page);
}

// The page follows the finger, with the previous one below it. Undefined if it is not known what that looks like.
// For npCard, see nowplaying-card.js
function pageBackStart() {
    let view = pageSlideView;
    let page = view.pageElement;
    let depth = view.history.length-1;
    let prev = view.history[depth];
    let copy = pageBackCopies[depth];
    // See browseGoHome()
    let items = depth>0 ? prev.items : view.$store.state.detailedHomeItems.length>0 && view.grid.use ? view.topExtra.concat(view.top) : view.top;
    if (undefined==copy || prev.needsRefresh || prev.searchActive || view.searchActive || view.prevPage || undefined!=view.fetchingItem ||
        copy.look!=pageBackLook(view, items)) {
        return undefined;
    }
    let slide = pageSlide = {page:page, copy:copy, started:true, anims:[]};
    pageSlideTry(() => pageSlideShow(page, copy), pageSlideStop);
    if (undefined==pageSlide) {
        return undefined;
    }
    copy.querySelectorAll('.grid-scroll').forEach(elem => { elem.scrollLeft = 0; }); // As these are when drawn again
    page.style.zIndex = 1;
    copy.style.zIndex = '';
    let width = window.innerWidth;
    return {dir:1, opening:false, forward:false, height:width, start:0, pos:0, anims:[], end:goBack => pageBackEnd(slide, goBack),
            parts:[[page, pos => ({transform:'translateX('+pos+'px)'})],
                   [copy, pos => ({transform:'translateX('+(-0.28*(width-pos))+'px)', filter:'brightness('+(0.7+(0.3*pos/width))+')'})]]};
}

// The real page is only changed now. The copy stays until that has been drawn, and scrolled to its position.
function pageBackEnd(slide, goBack) {
    if (slide!=pageSlide) { // Something else has been opened
        slide.page.style.transform = '';
        return;
    }
    if (!goBack) {
        pageSlideStop();
        return;
    }
    slide.swiped = true;
    pageSlideView.goBack();
    pageSlideView.$nextTick(() => requestAnimationFrame(() => requestAnimationFrame(() => {
        if (slide==pageSlide) {
            pageSlideStop();
        }
    })));
}

// Static copy of a page, as it looks now
function pageSlideCopy(page) {
    // The copy of a lazy image is empty at first, as it loads it again. So these are not lazy whilst they are copied.
    let lazy = Array.from(page.querySelectorAll('img')).filter(img => 'lazy'==img.loading && img.naturalWidth>0);
    lazy.forEach(img => { img.loading = 'eager'; });
    let copy = page.cloneNode(true);
    lazy.forEach(img => { img.loading = 'lazy'; });
    copy.querySelectorAll('img').forEach(img => { img.decoding = 'sync'; });
    copy.inert = true;
    copy.querySelectorAll('[id^=tbar-actions]').forEach(elem => elem.removeAttribute('id')); // See currentActionsMenu()
    copy.positions = Array.from(page.querySelectorAll(PAGE_SLIDE_SCROLLABLE), elem => [elem.scrollLeft, elem.scrollTop]);
    let style = getComputedStyle(document.documentElement); // Might not have been set yet, and then only the stylesheet has these
    PAGE_SLIDE_PROPERTIES.forEach(p => { copy.style.setProperty(p, style.getPropertyValue(p)); });
    return copy;
}

// Can only be scrolled once it is part of the document
function pageSlideScroll(copy) {
    copy.querySelectorAll(PAGE_SLIDE_SCROLLABLE).forEach((elem, i) => {
        [elem.scrollLeft, elem.scrollTop] = copy.positions[i];
    });
}

function pageSlideShow(page, copy) {
    page.parentNode.classList.add('page-slide');
    page.parentNode.appendChild(copy); // After the real page, so that getElementById() still finds that one
    page.parentNode.addEventListener('click', pageSlideClicked);
    pageSlideScroll(copy);
}

// To be called before the new contents of 'page' are drawn. A copy of the old contents then moves out of the way.
// If it has been opened 'from' a cover then it grows from that, or shrinks into it, see page-zoom.js
function pageSlideStart(page, back, isLoading, onLate, from) {
    // Not moved yet? Then the user still sees the page that was copied
    let copy = undefined!=pageSlide && !pageSlide.started ? pageSlide.copy : pageSlideCopy(page);
    pageSlideStop();
    let slide = pageSlide = {page:page, copy:copy, started:false, anims:[]};
    pageSlideShow(page, copy);

    let top = back ? copy : page;
    let below = back ? page : copy;
    top.style.zIndex = 1;
    below.style.zIndex = '';
    let frames = list => back ? list : list.slice().reverse();
    slide.anims.push(top.animate(frames(PAGE_SLIDE_TOP), PAGE_SLIDE_TIMING));
    slide.anims.push(below.animate(frames(PAGE_SLIDE_BELOW), PAGE_SLIDE_TIMING));
    slide.anims.forEach(anim => anim.pause());
    slide.anims[0].onfinish = () => {
        if (slide==pageSlide) {
            pageSlideStop();
        }
    };
    pageZoomTurn(slide, back, from);
    // Only move once the new contents have been drawn, and scrolled to their position
    let giveUp = Date.now()+PAGE_SLIDE_MAX_WAIT;
    let next = func => requestAnimationFrame(() => pageSlideTry(func, pageSlideStop));
    let play = () => {
        if (slide!=pageSlide) {
            return;
        }
        if (!isLoading()) {
            slide.started = true;
            if (!pageZoomStart(slide, back, from)) {
                slide.anims.forEach(anim => anim.play());
            }
        } else if (Date.now()<giveUp) {
            next(play);
        } else {
            pageSlideStop();
            onLate();
        }
    };
    next(() => next(play));
}

function pageSlideStop() {
    if (undefined==pageSlide) {
        return;
    }
    let anims = pageSlide.anims;
    pageZoomStop(pageSlide);
    pageSlide.copy.remove();
    pageSlide.page.style.zIndex = pageSlide.page.style.transform = '';
    pageSlide.page.parentNode.classList.remove('page-slide');
    pageSlide.page.parentNode.removeEventListener('click', pageSlideClicked);
    pageSlide = undefined;
    pageSlideTry(() => anims.forEach(anim => anim.cancel()), () => {});
}

// Nothing can be clicked whilst the pages move, as it would not be what the user sees. Going back repeatedly has to work.
function pageSlideClicked(event) {
    if (event.target!=event.currentTarget) { // The click that started the slide
        return;
    }
    pageSlideStop();
    let elem = document.elementFromPoint(event.clientX, event.clientY);
    if (null!=elem && null!=elem.closest('#back-button')) {
        bus.$emit('nav', 'browse');
    }
}

bus.$on('pageChanged', () => {
    pageSlideStop();
    pageSlideNewPage = true;
    requestAnimationFrame(() => requestAnimationFrame(() => { pageSlideNewPage = false; }));
});
bus.$on(['layoutChanged', 'windowWidthChanged'], pageSlideStop);
document.addEventListener('visibilitychange', pageSlideStop);
