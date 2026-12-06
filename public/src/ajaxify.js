// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// Move between pages without reloading, the same as NodeBB's ajaxify: a
// click on a link to one of our pages fetches the page's data from its API
// twin (/api/servers for /servers, see src/routes/helpers.js),
// renders the page's template with it, and puts the result in #content.
// Everything outside #content (the header, the hero scene, the footer)
// stays as it is.
//
// The sequence is NodeBB's, with the same hooks:
//
//   go()   action:ajaxify.start, then the data and the template load while
//          the current page fades out
//   swap   action:ajaxify.cleanup (the current page goes), then the new
//          page is rendered and in, action:ajaxify.contentLoaded
//   end()  the page's module starts, action:ajaxify.end
//
// On top of NodeBB's, we start loading a page as soon as the reader shows
// an interest in a link (the pointer rests on it, or presses it), so that
// by the time they click it is often already here. And we fade the old
// page out while the new one loads, which is time we wait for the network
// anyway.
//
// Anything that goes wrong on the way (the network, a response that isn't
// ours) falls back to loading the page the ordinary way, which shows the
// reader whatever there is to show.
//

import * as hooks from './modules/hooks';
import * as motion from './modules/motion';
import * as templates from './modules/templates';
import {text} from './modules/translator';

// The page modules, by template, each loaded with its page, the same as
// NodeBB's forum/<template> modules. A page without one has none.
//
const modules =
{
  home:    () => import (/* webpackChunkName: "client/home" */
                         './client/home'),
  servers: () => import (/* webpackChunkName: "client/servers" */
                         './client/servers')
};

// Return a promise for the module of the page with the template, or for
// undefined if it has none.
//
function load_module (name)
{
  const f = modules[name];
  return f !== undefined ? f () : Promise.resolve (undefined);
}

// Return the link that the event happened in, if any.
//
function link (ev)
{
  return ev.target instanceof Element ? ev.target.closest ('a[href]') : null;
}

// A prefetched page's data is used for this long, after which a click
// fetches it again. It is the server list that sets the bound: its data
// changes every few seconds.
//
const prefetch_ttl = 5000;

export let data = {};

let content = null;
let url = '';
let navigation = null;     // The AbortController of the go() in flight.
let page = null;           // The AbortController of the page showing.
const prefetched = new Map ();

// Return the path and query of the link, if it is one that ajaxify can
// take, or null if the browser has to (another site, an asset, a new tab).
//
// Note that a link to a part of the current page (#about) is ours too, so
// that we can scroll there the same way as after a move (see go()).
//
function target (a, e)
{
  if (a.target !== '' && a.target !== '_self' ||
      a.hasAttribute ('download') ||
      a.dataset.ajaxify === 'false' ||
      (e !== undefined && (e.button !== 0 || e.ctrlKey || e.metaKey ||
                           e.shiftKey || e.altKey)))
    return null;

  const u = new URL (a.href, location.href);

  if (u.origin !== location.origin ||
      /^\/(assets|api)\//.test (u.pathname) ||
      /\.[a-z0-9]+$/i.test (u.pathname))
    return null;

  return u.pathname + u.search + u.hash;
}

// Return the URL of the API twin of the page at the path: /api plus the
// path, but /api alone for the homepage (see src/routes/helpers.js).
//
function api (path)
{
  return '/api' + (path === '/' || path.startsWith ('/?') ? path.slice (1)
                                                          : path);
}

// Return a promise for the data of the page at the path (without the
// hash): the JSON of its API twin, whatever its status, since a 404 or a
// 500 comes with the data of its own page. Throw if the response is not
// ours (a proxy's error page, a lost connection).
//
async function fetch_data (path, signal)
{
  const r = await fetch (api (path), {
    headers: {'Accept': 'application/json'},
    credentials: 'same-origin',
    signal});

  if (!(r.headers.get ('content-type') ?? '').startsWith ('application/json'))
    throw new Error (`unexpected response for ${path}: HTTP ${r.status}`);

  const d = await r.json ();

  if (typeof d?.template?.name !== 'string')
    throw new Error (`invalid page data for ${path}`);

  return d;
}

// Return a promise for the data of the page at the path, the prefetched
// copy if there is a fresh one.
//
function load_data (path, signal)
{
  const p = prefetched.get (path);

  if (p !== undefined && performance.now () - p.time < prefetch_ttl)
  {
    prefetched.delete (path);
    return p.data;
  }

  return fetch_data (path, signal);
}

// Start loading the page at the path: its data, its template, and its
// module, unless we already have.
//
// We don't know the template of a page before its data arrives, but every
// page's path says which it is (/servers is servers, and the rest is home
// or a 404), so we guess from the path to start the template in parallel
// with the data.
// A wrong guess costs a chunk loaded for nothing and nothing else.
//
function prefetch (path)
{
  const p = prefetched.get (path);

  if (p !== undefined && performance.now () - p.time < prefetch_ttl)
    return;

  const d = fetch_data (path);
  d.catch (() => prefetched.delete (path));

  prefetched.set (path, {data: d, time: performance.now ()});

  const name = path.split ('?')[0] === '/servers' ? 'servers' : 'home';

  templates.preload (name).catch (() => {});
  load_module (name).catch (() => {});
}

// Update the head to the page's data: the title, the description, and the
// canonical link.
//
function update_head (d)
{
  document.title = text (d.title);
  document.documentElement.lang = d.lang;
  document.body.className = 'page-' + d.template.name;

  document.querySelector ('meta[name="description"]')
    ?.setAttribute ('content', text (d.description ?? 'global:description'));

  document.querySelector ('link[rel="canonical"]')
    ?.setAttribute ('href', location.origin + d.url);

  // Mark the link of the page in the navigation.
  //
  for (const a of document.querySelectorAll ('[data-nav]'))
  {
    if (a.dataset.nav === d.template.name)
      a.setAttribute ('aria-current', 'page');
    else
      a.removeAttribute ('aria-current');
  }
}

// Scroll to the element the hash names, or to the top if there is none.
// Note that a hash can name any id, so we look it up rather than use it as
// a selector.
//
function scroll_to_hash (hash, smooth)
{
  const e = hash.length > 1
    ? document.getElementById (decodeURIComponent (hash.slice (1)))
    : null;

  if (smooth)
    motion.scroll_to (e ?? 0);
  else
    window.scrollTo (0, e !== null ? e.getBoundingClientRect ().top + scrollY
                                   : 0);
}

// Start the page that is in #content: its module and its animations. If
// cold, then this is the page the server rendered.
//
async function end (d, hash, cold = false)
{
  page = new AbortController ();

  const signal = page.signal;
  const m = await load_module (d.template.name);

  // The reader may have moved on while the module loaded.
  //
  if (signal.aborted)
    return;

  motion.enter (content, () =>
  {
    m?.init ({root: content, data: d, signal});
    motion.intro (content, cold);
  });

  // Only once the page is in, so that the triggers measure where its
  // elements really are.
  //
  motion.refresh ();

  hooks.fire ('action:ajaxify.end', {url, data: d, hash});
}

// Stop the page that is showing: abort what its module listens to and
// revert its animations.
//
function cleanup ()
{
  hooks.fire ('action:ajaxify.cleanup', {url, data});

  page?.abort ();
  page = null;
  motion.leave ();
}

// Move to the page at the url (a path, with a query and a hash, if any).
// With pop, this is the browser moving through its history, which we
// follow rather than add to.
//
export async function go (to, {pop = false, scroll = null} = {})
{
  const u = new URL (to, location.href);
  const path = u.pathname + u.search;

  // A link to a part of the page that is showing only scrolls there, and
  // so does going back or forward between two parts of it.
  //
  if (path === url)
  {
    if (!pop && u.hash !== location.hash)
    {
      history.replaceState ({...history.state, scroll: scrollY}, '');
      history.pushState ({url: path + u.hash}, '', path + u.hash);
    }

    if (pop && scroll !== null)
      motion.scroll_to (scroll);
    else
      scroll_to_hash (u.hash, true);

    return;
  }

  navigation?.abort ();
  navigation = new AbortController ();

  const signal = navigation.signal;

  // Remember where the reader was on the page they are leaving, so that
  // coming back to it (back, forward) puts them there again.
  //
  if (!pop)
    history.replaceState ({...history.state, scroll: scrollY}, '');

  hooks.fire ('action:ajaxify.start', {url: path});

  let d;

  try
  {
    const p = load_data (path, signal);

    // Load the template and the module along with the data, and fade the
    // page out meanwhile, so that by the time all are here there is
    // nothing left to wait for.
    //
    [d] = await Promise.all ([
      p,
      p.then ((x) => Promise.all ([templates.preload (x.template.name),
                                   load_module (x.template.name)])),
      motion.fade_out (content)]);

    if (signal.aborted)
      return;

    hooks.fire ('action:ajaxify.dataLoaded', {url: path, data: d});

    const html = await templates.render (d.template.name, d);

    if (signal.aborted)
      return;

    cleanup ();

    url = path;
    data = d;

    if (!pop)
      history.pushState ({url: path + u.hash}, '', path + u.hash);

    content.innerHTML = html;
    update_head (d);
  }
  catch (e)
  {
    if (signal.aborted)
      return;

    // Fall back to the browser, which will show whatever there is to show
    // (see above).
    //
    console.warn ('ajaxify:', e);
    location.assign (path + u.hash);
    return;
  }

  hooks.fire ('action:ajaxify.contentLoaded', {url, data: d});

  // Put the reader at the top of the new page, or where they were on it,
  // or at the part the hash names. Moving focus to the page tells a
  // screen reader that it has changed, which it otherwise has no way of
  // knowing.
  //
  if (scroll !== null)
    window.scrollTo (0, scroll);
  else
    scroll_to_hash (u.hash, false);

  content.focus ({preventScroll: true});
  motion.fade_in ();

  await end (d, u.hash);
}

// Take over the page that the server rendered, the same as NodeBB's
// coldLoad(): its data is in the page (see footer.tpl), so there is
// nothing to fetch or render, only the page's module to start.
//
export function cold_load ()
{
  content = document.getElementById ('content');

  const e = document.getElementById ('ajaxify-data');
  data = JSON.parse (e.textContent);
  e.remove ();

  url = location.pathname + location.search;

  // We restore the scroll position ourselves (see go()), so the browser
  // must not, or it would scroll the old page to where the new one was.
  //
  history.scrollRestoration = 'manual';
  history.replaceState ({url: url + location.hash}, '');

  // Take the clicks on our links.
  //
  document.addEventListener ('click', (ev) =>
  {
    const a = link (ev);
    const t = a !== null && !ev.defaultPrevented ? target (a, ev) : null;

    if (t !== null)
    {
      ev.preventDefault ();
      go (t);
    }
  });

  // Prefetch on interest: when the pointer rests on a link for a moment
  // (passing over it on the way elsewhere is not interest), and at once
  // when it is pressed, which comes a good 100ms before the click.
  //
  let timer = 0;

  const interest = (ev, delay) =>
  {
    const a = link (ev);
    const t = a !== null ? target (a) : null;

    if (t === null)
      return;

    const p = new URL (t, location.href);
    const path = p.pathname + p.search;

    if (path === url)
      return;

    clearTimeout (timer);
    timer = setTimeout (() => prefetch (path), delay);
  };

  document.addEventListener ('pointerover', (ev) => interest (ev, 80),
                             {passive: true});
  document.addEventListener ('pointerout', () => clearTimeout (timer),
                             {passive: true});
  document.addEventListener ('pointerdown', (ev) => interest (ev, 0),
                             {passive: true});
  document.addEventListener ('focusin', (ev) => interest (ev, 0));

  window.addEventListener ('popstate', (ev) =>
  {
    if (typeof ev.state?.url === 'string')
      go (ev.state.url, {pop: true, scroll: ev.state.scroll ?? null});
  });

  hooks.fire ('action:ajaxify.contentLoaded', {url, data});

  end (data, location.hash, true).then (() =>
  {
    if (location.hash.length > 1)
      scroll_to_hash (location.hash, false);
  });
}
