/**
 * LMS-Material
 *
 * Copyright (c) 2018-2026 Craig Drummond <craig.p.drummond@gmail.com>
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
const PAGE_SLIDE_SCROLLABLE = '.lms-list, .grid-scroll, #np-track-info';

var pageSlide = undefined; // The current slide, there is only ever one
var pageSlideLateReq = undefined; // Request for a page to open from home, which is shown already as it takes too long
var pageSlideNewPage = false; // Another main page (browse, queue, etc.) has been opened, and is not drawn yet

function pageSlideAllowed(state, page) {
    return !state.desktopLayout && 'browse'==state.page && !pageSlideNewPage && !document.hidden && undefined!=page.animate &&
           !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

// Browse has new contents, but still shows the previous ones. All that happens at once is a single change here,
// e.g. "go home, and open an album from there".
function pageSlideBrowse(view, prevDepth) {
    let depth = view.history.length;
    if (depth==prevDepth) {
        return;
    }
    let back = depth<prevDepth;
    let from = depth==prevDepth-1 ? pageZoomFroms[depth] : undefined;
    pageZoomFroms.length = Math.min(depth, prevDepth);
    // Search has a field with the focus, so that page must not move
    let isSearch = back ? null!=document.getElementById('browse-search-field') : (view.current && SEARCH_ID==view.current.id);
    // Opened from e.g. the queue, and not from what browse showed before
    let fromOther = !back && view.prevPage && 'browse'!=view.prevPage;
    // Home was only shown whilst waiting for this page
    let isLate = !back && undefined!=pageSlideLateReq && view.reqId==pageSlideLateReq;
    pageSlideLateReq = undefined;
    // Without contents yet, or home whilst something is opened from there. Not for others, they are shown and then refreshed.
    let isLoading = () => undefined!=view.fetchingItem && (!back || 0==depth);
    if (isSearch || fromOther || isLate || (0==depth && view.homeTimeout) || !pageSlideAllowed(view.$store.state, view.pageElement)) {
        pageSlideStop();
        return;
    }
    if (!back) {
        from = pageZoomFroms[prevDepth] = pageZoomFrom(view);
    }
    pageSlideStart(view.pageElement, back, isLoading, () => { pageSlideLateReq = 0==depth ? view.reqId : undefined; }, from);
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
    PAGE_SLIDE_PROPERTIES.forEach(p => { copy.style.setProperty(p, document.documentElement.style.getPropertyValue(p)); });
    return copy;
}

// Can only be scrolled once it is part of the document
function pageSlideScroll(copy) {
    copy.querySelectorAll(PAGE_SLIDE_SCROLLABLE).forEach((elem, i) => {
        [elem.scrollLeft, elem.scrollTop] = copy.positions[i];
    });
}

// To be called before the new contents of 'page' are drawn. A copy of the old contents then moves out of the way.
// If it has been opened 'from' a cover then it grows from that, or shrinks into it, see page-zoom.js
function pageSlideStart(page, back, isLoading, onLate, from) {
    // Not moved yet? Then the user still sees the page that was copied
    let copy = undefined!=pageSlide && !pageSlide.started ? pageSlide.copy : pageSlideCopy(page);
    pageSlideStop();
    page.parentNode.classList.add('page-slide');
    page.parentNode.appendChild(copy); // After the real page, so that getElementById() still finds that one
    page.parentNode.addEventListener('click', pageSlideClicked);
    pageSlideScroll(copy);

    let top = back ? copy : page;
    let below = back ? page : copy;
    top.style.zIndex = 1;
    below.style.zIndex = '';
    let frames = list => back ? list : list.slice().reverse();
    let slide = pageSlide = {page:page, copy:copy, started:false, anims:[]};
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
            requestAnimationFrame(play);
        } else {
            pageSlideStop();
            onLate();
        }
    };
    requestAnimationFrame(() => requestAnimationFrame(play));
}

function pageSlideStop() {
    if (undefined==pageSlide) {
        return;
    }
    pageZoomStop(pageSlide);
    pageSlide.anims.forEach(anim => anim.cancel());
    pageSlide.copy.remove();
    pageSlide.page.style.zIndex = '';
    pageSlide.page.parentNode.classList.remove('page-slide');
    pageSlide.page.parentNode.removeEventListener('click', pageSlideClicked);
    pageSlide = undefined;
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
