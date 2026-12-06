// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The server list's module (see ajaxify.js for when it runs).
//
// The page arrives with every server already a row in the table, sorted
// by players and with the empty servers hidden (see servers.tpl), and the
// same servers, in the same order, in the page data. So the rows and the
// servers line up, and filtering and sorting never render anything:
// filtering sets each row's hidden, and sorting moves the rows. Only a
// refresh renders, and then only the rows (the servers block of the
// template), with the new data.
//
// The work is small in any case (a few hundred rows), but we still do it
// at most once a frame, since the search field asks for it with every key.
//
// The page can also come without the list, as pending, which is how
// ajaxify asks for it so as not to wait on the master server (see
// controllers/servers.js). We then fetch the list straight away, the same
// as the refresh button does, while an arc turns in its place.
//

import {gsap, add, refresh} from '../modules/motion';
import {text} from '../modules/translator';
import * as templates from '../modules/templates';
import {dropdown} from '../modules/dropdown';

const collator = new Intl.Collator (undefined, {sensitivity: 'base',
                                                numeric: true});

// Return the mode of the server as the page names it.
//
function mode (s)
{
  return s.gametype !== '' ? text ('servers:mode.' + s.gametype) : s.custom;
}

// How each column sorts, ascending. The ties go by the busier server,
// which is what the reader most likely wants on top among equals.
//
const busier = (a, b) => b.players - a.players || b.bots - a.bots;

const columns =
{
  name:    (a, b) => collator.compare (a.name, b.name) || busier (a, b),
  players: (a, b) => a.players - b.players || a.bots - b.bots,
  map:     (a, b) => collator.compare (a.map, b.map) || busier (a, b),
  mode:    (a, b) => collator.compare (mode (a), mode (b)) || busier (a, b)
};

// Which servers each choice of the show filter shows.
//
const shows =
{
  players: (s) => s.players !== 0,
  bots:    (s) => s.players + s.bots !== 0,
  all:     () => true
};

// The page, with everything it keeps between frames.
//
class server_list
{
  #root;
  #lang;
  #signal;

  #rows;                   // tbody
  #region;
  #empty;
  #error;
  #loading;
  #summary;
  #updated;
  #announce;
  #refresh;
  #form;
  #headers;

  #entries = [];           // {server, row, key}, in the order of the rows.
  #shown = 0;              // How many of them the filters show.
  #total_players = 0;
  #updated_at = null;

  #sort = {column: 'players', descending: true};
  #dropdowns = [];
  #frame = 0;
  #announcing = 0;
  #refreshing = false;

  constructor (root, data, signal)
  {
    this.#root = root;
    this.#lang = data.lang;
    this.#signal = signal;

    const f = (id) => root.querySelector ('#servers-' + id);

    this.#rows = f ('rows');
    this.#region = f ('region');
    this.#empty = f ('empty');
    this.#error = f ('error');
    this.#loading = f ('loading');
    this.#summary = f ('summary');
    this.#updated = f ('updated');
    this.#announce = f ('announce');
    this.#refresh = f ('refresh');
    this.#form = f ('filters');
    this.#headers = [...root.querySelectorAll ('th[data-sort]')];

    this.#take (data);
    this.#listen ();

    // The controls do nothing without the script, so the page comes with
    // them disabled (see servers.tpl).
    //
    for (const e of this.#form.elements)
      e.disabled = false;

    this.#refresh.disabled = false;

    this.#dropdowns = [...this.#form.querySelectorAll ('select')]
      .map ((e) => new dropdown (e, signal));

    if (data.pending)
      this.#reload (text ('servers:text.loading'));
  }

  // Take the servers in the data as the list, lining them up with the
  // rows that are in the table.
  //
  #take (data)
  {
    const rs = this.#rows.rows;

    this.#entries = data.servers.map ((s, i) => ({
      server: s,
      row: rs[i],
      key: [s.name, s.map, mode (s), s.mod, s.address].join ('\n')
        .toLocaleLowerCase (this.#lang)}));

    this.#shown = data.shown;
    this.#total_players = data.players;
    this.#updated_at = data.updated !== '' ? new Date (data.updated) : null;
  }

  #listen ()
  {
    const o = {signal: this.#signal};

    // Filter as the reader types, and say what came of it once they stop,
    // which the reader of a screen reader would otherwise have to find out
    // by counting rows.
    //
    this.#form.addEventListener ('input', () => this.#schedule (true), o);
    this.#form.addEventListener ('submit', (e) => e.preventDefault (), o);

    for (const h of this.#headers)
    {
      h.querySelector ('button').addEventListener ('click', () =>
      {
        const c = h.dataset.sort;

        // A new column starts in its natural direction: the busiest
        // servers first, the names from A.
        //
        this.#sort = c === this.#sort.column
          ? {column: c, descending: !this.#sort.descending}
          : {column: c, descending: c === 'players'};

        this.#apply ({sort: true});
        this.#say (text (this.#sort.descending ? 'servers:text.descending'
                                               : 'servers:text.ascending',
                         h.querySelector ('span').textContent));
      }, o);
    }

    this.#root.querySelector ('#servers-reset').addEventListener ('click', () =>
    {
      this.#form.reset ();
      this.#form.elements.show.value = 'all';
      this.#dropdowns.forEach ((d) => d.sync ());
      this.#apply ({});
      this.#say (this.#summary_text ());
    }, o);

    const reload = () => this.#reload ();

    this.#refresh.addEventListener ('click', reload, o);
    this.#root.querySelector ('#servers-retry').addEventListener ('click',
                                                                  reload, o);
    this.#preview (o);
    this.#show_time ();
  }

  // Filter at the next frame, announcing the result once the reader has
  // stopped typing for a moment.
  //
  #schedule (announce)
  {
    cancelAnimationFrame (this.#frame);
    this.#frame = requestAnimationFrame (() => this.#apply ({}));

    if (announce)
    {
      clearTimeout (this.#announcing);
      this.#announcing = setTimeout (() => this.#say (this.#summary_text ()),
                                     700);
    }
  }

  // Bring the table in line with the filters and, if asked to, the sort.
  //
  #apply ({sort = false})
  {
    const els = this.#form.elements;
    const words = els.search.value.toLocaleLowerCase (this.#lang)
      .split (/\s+/).filter ((w) => w !== '');
    const m = els.mode.value;
    const show = shows[els.show.value] ?? shows.all;

    // Sort first, by moving the rows into the new order in one go. The
    // fragment means one change to the table rather than one per row.
    //
    if (sort)
    {
      const c = columns[this.#sort.column];
      const d = this.#sort.descending ? -1 : 1;

      this.#entries.sort ((a, b) => d * c (a.server, b.server));

      const f = document.createDocumentFragment ();

      for (const e of this.#entries)
        f.append (e.row);

      this.#rows.append (f);

      for (const h of this.#headers)
      {
        if (h.dataset.sort === this.#sort.column)
          h.setAttribute ('aria-sort', this.#sort.descending ? 'descending'
                                                             : 'ascending');
        else
          h.removeAttribute ('aria-sort');
      }
    }

    // Then filter, only touching the rows whose state changes, since
    // every change to hidden means a layout.
    //
    let n = 0;

    for (const e of this.#entries)
    {
      const s = e.server;
      const ok = show (s) &&
                 (m === '' ||
                  (m.startsWith ('custom:') ? s.custom === m.slice (7)
                                            : s.gametype === m)) &&
                 words.every ((w) => e.key.includes (w));

      if (e.row.hidden === ok)
        e.row.hidden = !ok;

      if (ok)
        n++;
    }

    this.#shown = n;
    this.#region.hidden = n === 0;
    this.#empty.hidden = n !== 0;
    this.#summary.firstChild.nodeValue = this.#summary_text () + ' ';
  }

  #summary_text ()
  {
    const f = new Intl.NumberFormat (this.#lang);

    return text ('servers:text.summary',
                 f.format (this.#shown),
                 f.format (this.#entries.length),
                 f.format (this.#total_players));
  }

  // Show when the list was fetched, in the reader's time zone, which only
  // the browser knows.
  //
  #show_time ()
  {
    this.#updated.textContent = this.#updated_at !== null
      ? text ('servers:text.updated',
              new Intl.DateTimeFormat (this.#lang, {timeStyle: 'short'})
                .format (this.#updated_at))
      : '';
  }

  #say (s)
  {
    // A live region only speaks when its text changes, so the same text
    // twice in a row (sorting back and forth) needs a nudge.
    //
    this.#announce.textContent =
      this.#announce.textContent === s ? s + ' ' : s;
  }

  // Fetch the list and render its rows, announcing the message meanwhile:
  // that we are loading the list the first time, and refreshing it after.
  //
  async #reload (message = text ('servers:text.refreshing'))
  {
    if (this.#refreshing)
      return;

    this.#refreshing = true;
    this.#refresh.setAttribute ('aria-disabled', 'true');
    this.#say (message);

    try
    {
      const r = await fetch ('/api/servers', {
        headers: {'Accept': 'application/json'},
        cache: 'no-cache',
        signal: this.#signal});

      if (!r.ok)
        throw new Error (`unexpected HTTP status ${r.status}`);

      const d = await r.json ();

      if (d.failed)
        throw new Error ('server list unavailable');

      const html = await templates.render ('servers', d, 'servers');

      if (this.#signal.aborted)
        return;

      this.#rows.innerHTML = html;
      this.#loading.hidden = true;
      this.#take (d);
      this.#update_modes (d.modes);
      this.#error.hidden = true;
      this.#apply ({sort: true});
      this.#show_time ();
      this.#say (this.#summary_text ());

      // The table may now be longer or shorter, which moves what comes
      // after it.
      //
      add (() => gsap.fromTo (this.#rows, {autoAlpha: 0.4}, {autoAlpha: 1,
                                                             duration: 0.3}));
      refresh ();
    }
    catch (e)
    {
      if (this.#signal.aborted)
        return;

      console.warn ('servers:', e);

      this.#loading.hidden = true;

      // Keep showing the list we have, if any, since a list from a minute
      // ago is more use than none.
      //
      if (this.#entries.length === 0)
      {
        this.#region.hidden = true;
        this.#empty.hidden = true;
        this.#error.hidden = false;

        // A page that came pending has an empty summary (see servers.tpl),
        // which would otherwise stay that way.
        //
        this.#summary.firstChild.nodeValue =
          text ('servers:text.failed') + ' ';
      }

      this.#say (text ('servers:text.failed'));
    }
    finally
    {
      this.#refreshing = false;
      this.#refresh.removeAttribute ('aria-disabled');
    }
  }

  // Offer the modes of the new list, keeping the choice if it is still
  // there.
  //
  #update_modes (modes)
  {
    const s = this.#form.elements.mode;
    const was = s.value;

    s.length = 1;

    for (const m of modes)
    {
      const o = new Option (m.key !== undefined ? text (m.key) : m.label,
                            m.value);

      if (m.key === undefined)
        o.translate = false;

      s.add (o);
    }

    s.value = modes.some ((m) => m.value === was) ? was : '';
  }

  // Show the map's thumbnail by the pointer while it rests on a map name.
  //
  // The thumbnail follows the pointer with quickTo(), which reuses one
  // tween per axis rather than creating one for every move. We only
  // listen for moves while it shows, and position it in the frame after
  // the move, so a burst of moves costs one update.
  //
  #preview (o)
  {
    const p = this.#root.querySelector ('#servers-preview');

    if (matchMedia ('(hover: none)').matches)
      return;

    const img = p.querySelector ('img');
    const name = p.querySelector ('p');

    const {x, y, fade} = add (() => ({
      x: gsap.quickTo (p, 'x', {duration: 0.35, ease: 'power3.out'}),
      y: gsap.quickTo (p, 'y', {duration: 0.35, ease: 'power3.out'}),
      fade: gsap.quickTo (p, 'autoAlpha', {duration: 0.15, ease: 'none'})}));

    let current = null;

    // Keep the thumbnail inside the viewport: to the right of and below
    // the pointer, unless that runs off the edge. If now, then it jumps
    // there, which is what a thumbnail that is coming in should do rather
    // than fly over from wherever it last was.
    //
    const place = (e, now) =>
    {
      const w = p.offsetWidth;
      const h = p.offsetHeight;
      const px = e.clientX + 16 + w > innerWidth ? e.clientX - 16 - w
                                                 : e.clientX + 16;
      const py = e.clientY + 16 + h > innerHeight ? e.clientY - 16 - h
                                                  : e.clientY + 16;

      x (px, now ? px : undefined);
      y (py, now ? py : undefined);
    };

    const move = (e) => place (e, false);

    this.#rows.addEventListener ('pointerover', (e) =>
    {
      const t = e.target.closest ('[data-preview]');

      if (t === current)
        return;

      current = t;

      if (t === null)
      {
        fade (0);
        removeEventListener ('pointermove', move);
        return;
      }

      if (img.getAttribute ('src') !== t.dataset.preview)
        img.src = t.dataset.preview;

      name.textContent = t.textContent;
      place (e, gsap.getProperty (p, 'opacity') < 0.05);
      fade (1);
      addEventListener ('pointermove', move, {passive: true, ...o});
    }, o);

    this.#rows.addEventListener ('pointerleave', () =>
    {
      current = null;
      fade (0);
      removeEventListener ('pointermove', move);
    }, o);
  }
}

export function init ({root, data, signal})
{
  new server_list (root, data, signal);
}
