// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// Draw the hero scene, off the page's thread.
//
// The page hands us the canvas (an OffscreenCanvas, see index.js) and
// everything else happens here: fetching and decoding the bundle, building
// the scene, and drawing it. So the page's thread spends nothing on the
// scene, which keeps scrolling, input, and the page's own animations as
// smooth as they would be without it. Even a frame that takes the GPU long
// only delays the next frame here.
//
// The messages we take:
//
//   {type: 'init', canvas, base, shot, width, height, dpr, running}
//   {type: 'resize', width, height}
//   {type: 'run', running}
//   {type: 'frame'}            draw the next frame, if running
//
// and the ones we send:
//
//   {type: 'ready'}            the first frame is drawn
//   {type: 'drawn'}            the frame asked for is done
//   {type: 'failed', message}  loading failed, or there is no WebGL 2
//   {type: 'lost'}             the context is lost
//
// Note that we don't decide when to draw: the page asks for each frame,
// from its own requestAnimationFrame(), and asks for the next only once we
// say this one is drawn (see index.js). We used to keep our own
// requestAnimationFrame() loop here, and Firefox keeps calling that one
// when the window can't be seen (another window over it, a workspace we
// are not on), where it no longer paints the page. Each frame we drew then
// waited in the browser for a paint that never came, and those frames
// piled up in its memory until there was none left. The page's own
// requestAnimationFrame() stops when the page isn't painted, so frames
// asked for from there can't pile up, and waiting for drawn keeps at most
// one in flight whatever the browser does.
//

import {create_scene} from './scene';

// The camera circles the shot's target at radius and height, looking at
// it, and sweeps slowly back and forth along part of that circle. heading
// is the compass direction (in degrees) the sweep is centered on and arc
// gives its two ends relative to that. Along the way the distance and
// height drift a little (by wobble and bob), which gives the move some
// life.
//
// Note that the bundles only have what can be seen from this path, so a
// shot can't be moved without regenerating its bundle, otherwise holes
// will start to show.
//
// Place the camera where it is t seconds into the shot. The sweep follows
// a cosine, so it eases in and out at the ends.
//
function place (camera, shot, t)
{
  const {target, radius, height, heading, arc, period} = shot;
  const bob = shot.bob ?? 0;
  const wobble = shot.wobble ?? 0;

  const k = 0.5 - 0.5 * Math.cos ((t / period) * Math.PI * 2);
  const a = ((heading + arc[0] + (arc[1] - arc[0]) * k) * Math.PI) / 180;
  const r = radius - wobble * Math.sin ((t / period) * Math.PI * 4);
  const h = height + bob * Math.sin ((t / period) * Math.PI * 2 + 1.3);

  camera.position.set (target[0] + r * Math.sin (a),
                       h,
                       target[2] + r * Math.cos (a));
  camera.lookAt (target[0], target[1], target[2]);
}

// We draw at most 30 frames a second. The camera takes minutes over a
// sweep, so a faster rate would hardly show, while each frame costs a
// whole scene of GPU time that the page's animations then go without.
//
// The interval is a few milliseconds shorter than a frame, since the
// page's requests are not evenly spaced: with the exact interval we would miss
// every other one and end up drawing at half the rate.
//
const rate = 30;

function interval ()
{
  return 1000 / rate - 4;
}

let scene = null;
let shot = null;
let size = {width: 1, height: 1};
let dpr = 1;
let running = false;
let wanted = false;        // Whether the page wants us running.
let clock = 0;
let prev = 0;
let last = 0;

function resize ()
{
  const {width: w, height: h} = size;
  const aspect = w / h;

  // Narrow screens get a wider vertical field of view so that the subject
  // stays in frame. We cap it at 60 degrees, which keeps it inside the 62
  // the bundles were cut for.
  //
  scene.camera.fov = aspect >= 1.4
    ? 38
    : Math.min (60, 38 * (1.4 / aspect) ** 0.6);
  scene.resize (w, h, dpr);
}

function draw (now)
{
  const dt = Math.min ((now - prev) / 1000, 0.1);
  prev = now;

  if (running)
    clock += dt;

  place (scene.camera, shot, clock);
  scene.render (clock);
}

function tick (now)
{
  if (now - last < interval ())
    return;

  last = now;
  draw (now);
}

function run (go)
{
  if (go === running)
    return;

  running = go;

  if (go)
    prev = last = performance.now ();
}

async function init (m)
{
  shot = m.shot;
  size = {width: m.width, height: m.height};
  dpr = m.dpr;
  wanted = m.running;

  // A context we can't get is a scene we can't draw, which the page treats
  // the same as a bundle that fails to load.
  //
  m.canvas.addEventListener ('webglcontextlost', (e) =>
  {
    e.preventDefault ();
    run (false);
    postMessage ({type: 'lost'});
  });

  scene = await create_scene (m.canvas, {base: m.base,
                                         params: shot.grade,
                                         antialias: true});

  // Start at a random point of the shot so that repeat visits open on
  // different views. Without motion this is also the still frame we show.
  //
  clock = Math.random () * shot.period;
  prev = performance.now ();

  resize ();
  draw (prev);
  postMessage ({type: 'ready'});

  run (wanted);
}

onmessage = (e) =>
{
  const m = e.data;

  switch (m.type)
  {
    case 'init':
    {
      init (m).catch ((x) => postMessage ({type: 'failed',
                                           message: String (x?.message ?? x)}));
      break;
    }
    case 'resize':
    {
      size = {width: m.width, height: m.height};

      if (scene !== null)
      {
        resize ();

        // A resize clears the drawing buffer, so a still scene needs its
        // frame again.
        //
        if (!running)
          draw (performance.now ());
      }
      break;
    }
    case 'frame':
    {
      // Note that we say drawn even when we didn't draw (before we run, and
      // after we stop), so that the page is never left waiting.
      //
      if (scene !== null && running)
        tick (performance.now ());

      postMessage ({type: 'drawn'});
      break;
    }
    case 'run':
    {
      // Until the scene is ready we only remember what the page wants,
      // which init() then does.
      //
      wanted = m.running;

      if (scene !== null)
        run (wanted);
      break;
    }
  }
};
