// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The server list behind /servers: what the master server knows about,
// normalized and kept for a few seconds.
//
// The browser could ask the master server itself, but then the master
// server would have to allow our origin (CORS), every visitor would add to
// its load, and its entries (names full of the game's color codes, fields
// we don't use) would go out as they are. Instead we ask once per TTL,
// whatever the number of visitors, and serve a list that has only what the
// page shows, cleaned up.
//

const nconf = require ('nconf');
const winston = require ('winston');

const {cache} = require ('./cache');
const {fetch_json} = require ('./request');
const {what} = require ('./utils');

// The list is a few hundred entries of a few hundred bytes each, so this
// leaves room for it to grow by an order of magnitude.
//
const limit = 8 * 1024 * 1024;

// The game's own modes, which the page names in the reader's language. Any
// other gametype is a custom mode from a mod, shown by its own name.
//
const official = new Set (['dm', 'war', 'sd', 'sab', 'dom', 'koth', 'ctf',
                           'dd', 'arena', 'oneflag', 'gtnw', 'vip']);

// Return the text with the game's color codes (^1, ^7) and icon shortcodes
// (:skull:) removed and the whitespace collapsed.
//
function clean (s)
{
  return String (s).replace (/\^./g, '')
                   .replace (/:[A-Za-z0-9_]+:/g, ' ')
                   .replace (/\s+/g, ' ')
                   .trim ();
}

function count (v)
{
  const n = Number (v);
  return Number.isInteger (n) && n > 0 ? Math.min (n, 1024) : 0;
}

// Return the entry of the master server's list as the page shows it, or
// null if it is unusable: an address that isn't one, or a name that the
// master server couldn't decode (U+FFFD), which is better left out than
// shown as a row of question marks.
//
function normalize (e)
{
  if (typeof e !== 'object' || e === null ||
      String (e.hostname ?? '').includes ('�'))
    return null;

  const ip = String (e.ip ?? '');
  const port = Number (e.port);

  if (!/^[A-Za-z0-9.:_\-[\]]{1,64}$/.test (ip) ||
      !Number.isInteger (port) || port < 1 || port > 65535)
    return null;

  const address = (ip.includes (':') ? `[${ip}]` : ip) + ':' + port;
  const gametype = typeof e.gametype === 'string' ? e.gametype : '';

  return {
    name: clean (e.hostname ?? '').slice (0, 128) || address,
    address,
    players: count (e.clients),
    bots: count (e.bots),
    max: count (e.sv_maxclients),
    map: clean (e.mapname_display || e.mapname || '').slice (0, 64),

    // The map's own name (mp_rust) is what its thumbnail is named after,
    // and it ends up in a URL, so we only keep one that looks like it.
    //
    mapname: /^mp_[a-z0-9_]{1,60}$/.test (e.mapname) ? e.mapname : '',

    gametype: official.has (gametype) ? gametype : '',
    custom: gametype !== '' && !official.has (gametype)
      ? clean (e.gametype_display || gametype).slice (0, 64)
      : '',
    mod: typeof e.fs_game === 'string'
      ? clean (e.fs_game.replace (/^mods\//, '')).slice (0, 64)
      : ''};
}

async function load ()
{
  const r = await fetch_json (nconf.get ('servers:url'),
                              {timeout: nconf.get ('servers:timeout'), limit});

  if (!Array.isArray (r?.servers))
    throw new Error ('master server response is not a server list');

  return {updated: new Date ().toISOString (),
          servers: r.servers.map (normalize).filter ((s) => s !== null)};
}

let servers = null;

// Set up the cache. A list a few minutes old is still useful while the
// master server is down (the page says how old it is), and we give the
// master server a few seconds before asking again after a failure.
//
// Note also the revalidate window. Without it, the first reader past ttl
// waits for the master server, and on a quiet site that is most readers.
// With it, they get the list that we have at once while we fetch a new
// one for whoever comes next. Five minutes is the same as stale_if_error
// and otherwise somewhat arbitrary: past that, a list feels too old to
// show before we ask again.
//
function init ()
{
  servers = new cache (load, {
    ttl: nconf.get ('servers:ttl'),
    revalidate: 5 * 60 * 1000,
    stale_if_error: 5 * 60 * 1000,
    retry: 5 * 1000,
    failed: (e) => winston.warn (
      'unable to refresh server list: ' + what (e),
      {infos: ['serving the list from ' +
               Math.round (servers.age () / 1000) + ' second(s) ago']})});
}

function get ()
{
  return servers.get ();
}

function version ()
{
  return servers.version ();
}

module.exports = {normalize, clean, init, get, version};
