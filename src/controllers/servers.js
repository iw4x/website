// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const fs = require ('fs');
const path = require ('path');
const winston = require ('winston');

const servers = require ('../servers');
const {paths} = require ('../constants');
const {what} = require ('../utils');

// The maps that have a thumbnail (public/server-list/maps/<map>.webp),
// which the page shows when the pointer rests on a row. We only link the
// ones that exist, so that no request ends in a 404.
//
const thumbnails = new Set (
  fs.readdirSync (path.join (paths.public_dir, 'server-list', 'maps'))
    .filter ((f) => f.endsWith ('.webp'))
    .map ((f) => f.slice (0, -5)));

// Return the rows of the page: the servers sorted by players, the busiest
// first, which is how the page starts out, and marked as hidden if they
// have no players, since the page starts out showing only those that do
// (see client/servers.js, which takes over from here).
//
function rows (ss)
{
  return ss
    .toSorted ((a, b) => b.players - a.players ||
                         b.bots - a.bots ||
                         a.name.localeCompare (b.name))
    .map ((s) => ({
      ...s,
      hidden: s.players === 0,
      mode_key: s.gametype !== '' ? 'servers:mode.' + s.gametype : '',
      thumbnail: thumbnails.has (s.mapname)
        ? `/assets/server-list/maps/${s.mapname}.webp`
        : ''}));
}

// With ?list=later, answer straight away with the page minus the list,
// which the page then fetches by itself (see client/servers.js). ajaxify
// asks this way so that a move to the list doesn't wait on the master
// server. Note that the empty list then means nothing, so we mark the
// page as pending, and it shows a turning arc. The notices for an empty
// list and for a failed one both stay hidden.
//
async function get (req, res)
{
  const pending = req.query.list === 'later';
  let list = null;

  if (!pending)
  {
    try
    {
      list = await servers.get ();
    }
    catch (e)
    {
      winston.debug ('no server list to show: ' + what (e));
    }
  }

  const rs = list !== null ? rows (list.servers) : [];
  const shown = rs.filter ((r) => !r.hidden);

  // The modes that the filter offers: those of the servers in the list,
  // the game's own first, in the game's order, then the custom ones by
  // name.
  //
  const official = [...new Set (rs.filter ((r) => r.gametype !== '')
                                  .map ((r) => r.gametype))]
    .map ((g) => ({value: g, key: 'servers:mode.' + g}));

  const custom = [...new Set (rs.filter ((r) => r.custom !== '')
                                .map ((r) => r.custom))]
    .sort ((a, b) => a.localeCompare (b))
    .map ((c) => ({value: 'custom:' + c, label: c}));

  res.render ('servers', {
    title: 'servers:title',
    description: 'servers:description',
    pending,
    failed: !pending && list === null,
    updated: list?.updated ?? '',
    servers: rs,
    modes: [...official, ...custom],
    total: rs.length,
    shown: shown.length,
    players: rs.reduce ((n, r) => n + r.players, 0),
    empty: list !== null && shown.length === 0,
    listed: list !== null && shown.length !== 0});
}

module.exports = {get, rows};
