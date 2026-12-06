// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The hero scene: one of the multiplayer maps, drawn behind the top of the
// page (see header.tpl for where it lives and _shell.scss for how it is
// laid out).
//
// There are two parts to it. The scene is as tall as the top of the page
// that is showing (the element with data-hero), which we keep in step
// here, and when ajaxify moves to another page, we animate it to the new
// height. And the map itself is drawn by a worker (see worker.js), which
// we start once the page has loaded and keep drawing only while the scene
// can be seen.
//
// Each visit picks a map at random and fetches only that map's bundle,
// which is a few MB. To look at a particular map, add ?hero=<map> to the
// page URL (/?hero=mp_rust, say).
//
// All of this is decoration, so whatever goes wrong with the map leaves
// the page looking the way it does without it, the dark background of the
// scene. And we don't draw at all if the browser can't draw off the page's
// thread (no OffscreenCanvas) or the reader prefers to save data, since a
// bundle is a lot to spend on a backdrop then.
//

import * as hooks from '../hooks';
import {gsap, moving} from '../motion';
import shots from './shots.json';

let hero = null;           // The scene, #hero.
let scene = null;          // What fades in, #hero-scene.
let worker = null;
let ready = false;
let visible = true;        // Whether the scene is on the screen.
let wanted = true;         // Whether the page has a hero.
let follow = null;         // The ResizeObserver of the page's hero.
let sizing = null;         // The tween to the height of the page's hero.

// Return the height the scene should have for the page in content: that of
// its hero, or that of the header if it has none.
//
function height (content)
{
  const h = content.querySelector ('[data-hero]');
  return h !== null
    ? h.offsetHeight
    : document.getElementById ('site-header').offsetHeight;
}

// The frames we ask the worker for, while it runs.
//
// The worker draws a frame when we ask for one, and we ask from our own
// requestAnimationFrame(), for the next frame only once it says the last
// one is drawn (see worker.js for why). requestAnimationFrame() stops when
// the browser stops painting the page, a window that can't be seen in
// particular, and so do the frames, which is the point: a frame that is
// drawn but never painted waits in the browser's memory.
//
let pump = 0;              // The requestAnimationFrame() of the next ask.
let canvas_el = null;      // The canvas the worker draws into.
let drawing = false;       // Whether a frame is being drawn.

// The rows of the canvas (in CSS pixels from its top) that can be seen,
// for the worker to draw only those. The canvas is the height of the
// viewport and centered in #hero, so on a page with a short hero (the
// server browser's is 20rem) most of it is cut off, and once the reader
// scrolls, so is whatever went above the viewport.
//
// We keep the geometry from the last layout (see track()) and work with
// scrollY alone each frame, which unlike measuring the elements doesn't
// make the browser lay the page out. Note also the margin: the browser
// scrolls the page on its own, ahead of us, so a frame drawn for where the
// viewport was has to cover a little more than it.
//
let hero_top = 0;          // Of #hero, in the document.
let hero_height = 0;
let canvas_height = 0;

function track ()
{
  hero_top = hero.getBoundingClientRect ().top + scrollY;
  hero_height = hero.offsetHeight;
  canvas_height = canvas_el?.clientHeight ?? 0;
}

function clip ()
{
  const m = innerHeight / 4;
  const top = hero_top + (hero_height - canvas_height) / 2;
  const a = Math.max (scrollY - m, hero_top);
  const b = Math.min (scrollY + innerHeight + m, hero_top + hero_height);

  return [Math.max (0, a - top), Math.min (canvas_height, b - top)];
}

function ask ()
{
  pump = requestAnimationFrame (ask);

  if (!drawing)
  {
    drawing = true;
    worker.postMessage ({type: 'frame', clip: clip ()});
  }
}

function pumping (go)
{
  cancelAnimationFrame (pump);
  pump = 0;

  if (go && worker !== null)
    pump = requestAnimationFrame (ask);
}

// Tell the worker whether to keep drawing: only while the scene is on the
// screen, the tab is visible, the page has a hero, and the reader wants
// motion. Otherwise the last frame drawn stays up.
//
function update ()
{
  const running = visible && wanted && !document.hidden && moving ();

  worker?.postMessage ({type: 'run', running});
  pumping (running);
}

// Show the scene once the worker has its first frame, and only if the page
// still has a hero by then. With motion, it comes in out of a slight zoom,
// which settles it into place rather than having it appear.
//
function show ()
{
  if (!ready)
    return;

  if (wanted)
  {
    scene.dataset.ready = '';

    if (moving ())
      gsap.fromTo (scene,
                   {autoAlpha: 0, scale: 1.06},
                   {autoAlpha: 1,
                    scale: 1,
                    duration: 2.2,
                    ease: 'power2.out',
                    overwrite: true});
    else
      gsap.set (scene, {autoAlpha: 1, overwrite: true});
  }
  else
    gsap.to (scene, {autoAlpha: 0, duration: moving () ? 0.4 : 0,
                     overwrite: true});
}

// Follow the hero of the page in content: animate to its height (or jump,
// on the first page), and keep to it should it change later (the text
// wraps differently after a resize, say).
//
function attach (content, animate)
{
  follow?.disconnect ();

  const h = content.querySelector ('[data-hero]');
  const was = wanted;

  wanted = h !== null;

  // Note that the observer must leave the height alone until the tween is
  // done, including before its first frame: the tween takes the height it
  // starts from then, and the observer can get in first (when the page is
  // swapped in a frame's animation callbacks, which it is when its data
  // was prefetched), which would leave it nothing to animate. This is also
  // why we can't ask gsap.isTweening(), which is false until that frame.
  // And should the hero have changed while we animated, we catch up once
  // done.
  //
  sizing = gsap.to (hero, {height: height (content),
                           duration: animate && moving () ? 0.7 : 0,
                           ease: 'power3.inOut',
                           overwrite: true,
                           onComplete: () =>
                           {
                             if (h !== null)
                               gsap.set (hero, {height: h.offsetHeight});
                           }});

  if (h !== null)
  {
    follow = new ResizeObserver (() =>
    {
      if (sizing.progress () === 1)
        gsap.set (hero, {height: h.offsetHeight});
    });

    follow.observe (h);
  }

  if (wanted !== was)
    show ();

  update ();
}

function start_worker (container)
{
  const names = Object.keys (shots);
  const asked = new URLSearchParams (location.search).get ('hero');
  const name = names.includes (asked)
    ? asked
    : names[Math.floor (Math.random () * names.length)];

  // The canvas is as large as the viewport (see _shell.scss), so that is
  // the size of the drawing buffer, at a pixel ratio of at most 1.5, which
  // on a screen of twice the density is a little over half of its pixels.
  // The scene sits under a scrim, where the difference doesn't show, and
  // the pixels we don't draw are time the GPU has for everything else.
  //
  const canvas = document.createElement ('canvas');
  canvas_el = canvas;
  container.prepend (canvas); // Under the scrims (see header.tpl).

  const offscreen = canvas.transferControlToOffscreen ();

  // Note that webpack recognizes this form and bundles the worker, with
  // three.js, as a chunk of its own, which is only fetched here.
  //
  worker = new Worker (new URL ('./worker.js', import.meta.url),
                       {name: 'hero'});

  worker.onmessage = (e) =>
  {
    switch (e.data.type)
    {
      case 'ready':
      {
        ready = true;
        show ();
        break;
      }
      case 'drawn':
      {
        drawing = false;
        break;
      }
      case 'failed':
      case 'lost':
      {
        console.warn ('hero:', e.data.message ?? 'context lost');

        ready = false;
        pumping (false);
        worker.terminate ();
        worker = null;
        gsap.to (scene, {autoAlpha: 0, duration: moving () ? 0.6 : 0,
                         onComplete: () => canvas.remove ()});
        break;
      }
    }
  };

  const init = {type: 'init',
                canvas: offscreen,
                base: `${location.origin}/assets/hero/maps/${name}/`,
                shot: shots[name],
                width: canvas.clientWidth || innerWidth,
                height: canvas.clientHeight || innerHeight,
                dpr: Math.min (devicePixelRatio || 1, 1.5),
                running: false};

  worker.postMessage (init, [offscreen]);

  // Pass size changes on, at most once a frame, since a resize means a
  // new drawing buffer in the worker.
  //
  let pending = 0;

  new ResizeObserver (track).observe (hero);
  new ResizeObserver (() =>
  {
    track ();
    cancelAnimationFrame (pending);
    pending = requestAnimationFrame (() =>
    {
      if (canvas.clientWidth !== 0 && canvas.clientHeight !== 0)
        worker?.postMessage ({type: 'resize',
                              width: canvas.clientWidth,
                              height: canvas.clientHeight});
    });
  }).observe (canvas);

  new IntersectionObserver ((es) =>
  {
    visible = es.at (-1).isIntersecting;
    update ();
  }).observe (hero);

  document.addEventListener ('visibilitychange', update);
  matchMedia ('(prefers-reduced-motion: reduce)')
    .addEventListener ('change', update);

  update ();
}

export function start ()
{
  hero = document.getElementById ('hero');
  scene = document.getElementById ('hero-scene');

  const content = document.getElementById ('content');

  attach (content, false);

  hooks.on ('action:ajaxify.contentLoaded', () => attach (content, true));

  if (typeof OffscreenCanvas !== 'function' ||
      !('transferControlToOffscreen' in HTMLCanvasElement.prototype) ||
      navigator.connection?.saveData)
    return;

  // Start the worker once the page has loaded and the browser has a
  // moment, so that the bundle doesn't compete with what the page needs.
  // Not every browser has requestIdleCallback() (Safari, for one), and
  // there the load event is the best we have.
  //
  const idle = window.requestIdleCallback ?? ((f) => setTimeout (f, 0));
  const go = () => idle (() => start_worker (scene), {timeout: 2000});

  if (document.readyState === 'complete')
    go ();
  else
    addEventListener ('load', go, {once: true});
}
