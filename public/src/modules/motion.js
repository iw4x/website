// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The animation of the pages, with GSAP.
//
// Everything a page animates is created in the page's own GSAP context,
// scoped to #content, which ajaxify reverts before it replaces the page
// (see ajaxify.js). Reverting kills the page's tweens and scroll triggers
// and puts back the inline styles they set, so nothing of a page outlives
// it: no trigger still measuring elements that are gone, no tween still
// running on them. What persists across pages (the hero, the fade of
// #content itself) is created outside of any page context, once.
//
// The animations only exist for a reader who hasn't asked for reduced
// motion, which is what gsap.matchMedia() takes care of: it creates them
// when the condition starts to hold and reverts them when it stops, so a
// change of the preference applies at once, even mid-page.
//
// Note that the stylesheet hides the elements that are revealed
// (data-reveal) before the first paint (see _motion.scss), so what we
// animate there is always from hidden to shown, never from shown to hidden
// and back.
//

import {gsap} from 'gsap';
import {ScrollTrigger} from 'gsap/ScrollTrigger';
import {ScrollToPlugin} from 'gsap/ScrollToPlugin';

gsap.registerPlugin (ScrollTrigger, ScrollToPlugin);

// Tell the stylesheet that we are here, which stops its fallback (see
// _motion.scss).
//
document.documentElement.classList.add ('motion');

const reduce = matchMedia ('(prefers-reduced-motion: reduce)');
const motion = '(prefers-reduced-motion: no-preference)';

export {gsap, ScrollTrigger};

// The settings of every tween that moves text.
//
// By default, GSAP moves an element with a 3D transform while it animates
// (force3D: 'auto'), which puts it on a layer of its own that the GPU
// moves as an image, and switches back to 2D when it is done, which takes
// it off that layer again. Text on a layer is drawn differently (the
// antialiasing, and where it falls on the pixel grid), so the moment it
// comes off, it visibly snaps: sharper, and often half a pixel over. So
// for text we stay in 2D throughout, and the text is drawn the same way
// from the first frame to the last. A block of text is cheap to redraw;
// the hero, which is not, keeps its layer (see hero/index.js).
//
export const text = {force3D: false};

// Return true if the reader hasn't asked for reduced motion.
//
export function moving ()
{
  return !reduce.matches;
}

// The context of the page that is showing, if any.
//
let page = null;

// Run f in a new context for the page in root, reverting the context of
// the previous page first, if it is still around. Everything GSAP creates
// while f runs (synchronously) belongs to the page, and so does whatever
// is added later with add().
//
export function enter (root, f)
{
  leave ();

  // Note that we create the context empty and only then run f in it, so
  // that page is already set while f runs: f may call add() (the page's
  // module setting up what it animates later), which would otherwise find
  // no page.
  //
  page = gsap.context (() => {}, root);
  page.add (f);
}

// Revert the context of the page, if any.
//
export function leave ()
{
  page?.revert ();
  page = null;
}

// Add what f creates to the context of the page, for the animations that
// a page starts later, say, from an event handler. Return what f returns.
//
// If there is no page (it has been left while something was in flight),
// then f doesn't run and we return undefined.
//
export function add (f)
{
  return page !== null ? page.add (f) : undefined;
}

// Fade the elements in while they rise by distance pixels into place, one
// after the other, stagger seconds apart.
//
// Where we can, we move them by their position (top), not by a transform.
// Firefox doesn't snap text under a transform to the pixel grid, even a 2D
// one (see text above), so it draws the text slightly off the pixels for
// as long as the transform is there, and the text visibly jumps when the
// transform comes off. Text that top moves is laid out, and snapped, the
// same way on every frame. An element that is already positioned (say,
// absolute) would leave its place if it took top, so it gets a transform.
//
// Note that we fade the opacity alone and leave visibility be, which
// autoAlpha would not. An element that is hidden can't keep the focus: a
// reader who tabs to a link below the fold would lose it as soon as the
// scroll brought the link into view and its reveal hid it until its turn
// in the stagger. Faded out, it is just as invisible but keeps the focus.
//
// Note also that only the transform path takes text. With force3D, GSAP
// writes a transform even into a tween that moves nothing by one, and the
// top path doesn't clear transforms, so the element would keep a stray
// translate(0px). Any transform makes the element a stacking context,
// which then traps whatever is layered inside it: the filter form's
// dropdown ended up under the server table that comes after the form.
//
function rise (es, distance, {stagger, ...vars})
{
  es.forEach ((e, i) =>
  {
    const top = getComputedStyle (e).position === 'static';

    gsap.fromTo (e,
                 top ? {opacity: 0, position: 'relative', top: distance}
                     : {opacity: 0, y: distance},
                 {...vars,
                  opacity: 1,
                  delay: i * stagger,
                  ...(top ? {top: 0, clearProps: 'position,top'}
                          : {...text, y: 0, clearProps: 'transform'})});
  });
}

// If focus lands in an element that is still coming in (it may also be
// waiting for its turn in the stagger), then bring it in at once. A focus
// ring on something that we are still fading and moving is no use to the
// reader who tabbed there.
//
// Note that an element below the fold has no reveal yet when it takes the
// focus. The browser then scrolls it into view, its trigger fires, and it
// fades in over the usual 0.3 seconds, with the focus kept (see rise()).
// We could finish that one too, but the fade is short and the scroll is
// moving the page anyway, so it doesn't seem worth the trouble.
//
document.addEventListener ('focusin', (ev) =>
{
  const e = ev.target instanceof Element
    ? ev.target.closest ('[data-intro], [data-reveal]')
    : null;

  if (e !== null)
    gsap.getTweensOf (e).forEach ((t) => t.progress (1));
});

// Bring in the page in root: its data-intro elements in a short stagger,
// unless this is the page the server rendered (cold), whose top is shown
// as soon as it is painted (see _motion.scss), and its data-reveal
// elements as they scroll into view. Must be called within the page's
// context (see enter()).
//
export function intro (root, cold)
{
  const mm = gsap.matchMedia ();

  mm.add (motion, () =>
  {
    const is = root.querySelectorAll ('[data-intro]');

    if (!cold && is.length !== 0)
      rise ([...is], 16, {duration: 0.3, ease: 'power3.out', stagger: 0.03});

    // Batch the reveals, so that the elements that come into view
    // together (a row of features, say) come in as one staggered group
    // rather than each on its own. And reveal each once: hiding again on
    // the way back up only makes the reader wait for what they have
    // already seen.
    //
    ScrollTrigger.batch (root.querySelectorAll ('[data-reveal]'), {
      start: 'top 92%',
      once: true,
      onEnter: (es) => rise (es, 24, {duration: 0.3,
                                      ease: 'power3.out',
                                      stagger: 0.04,
                                      overwrite: true})});
  });

  // Without motion, the stylesheet doesn't hide anything, so there is
  // nothing to do.
}

// The fade of #content while ajaxify swaps the page, created once since
// #content stays. Note that we only fade it: a transform on #content would
// make it the containing block of anything fixed inside it (the server
// list's map preview) for as long as the transform is there.
//
let fade = null;

// Fade the page out. Return a promise that resolves once it is out.
//
export function fade_out (content)
{
  fade ??= gsap.to (content, {autoAlpha: 0,
                              duration: 0.12,
                              ease: 'power1.in',
                              paused: true});

  fade.duration (moving () ? 0.12 : 0);

  return new Promise ((resolve) =>
  {
    fade.eventCallback ('onComplete', resolve);
    fade.play ();

    if (fade.progress () === 1)
      resolve ();
  });
}

// Fade the page back in.
//
export function fade_in ()
{
  fade?.reverse ();
}

// Scroll the window to y, or to the element, smoothly with motion and at
// once without.
//
export function scroll_to (target)
{
  gsap.to (window, {
    scrollTo: {y: target, autoKill: true},
    duration: moving () ? 0.5 : 0,
    ease: 'power3.inOut',
    overwrite: true});
}

// Recompute the positions of the scroll triggers, once the layout has
// changed (a new page, a list that got longer).
//
export function refresh ()
{
  ScrollTrigger.refresh ();
}
