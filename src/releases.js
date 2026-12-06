// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The release archive on the homepage: the latest releases of the client,
// fetched from GitHub when the server runs rather than when the site is
// built, so that a new release shows up without a rebuild.
//
// GitHub limits unauthenticated clients to 60 requests an hour per
// address, which with the default TTL of ten minutes leaves plenty of
// room. A token (releases:token) raises that, should we ever need it.
//

const fs = require ('fs');
const nconf = require ('nconf');
const winston = require ('winston');

const {cache} = require ('./cache');
const {fetch_json} = require ('./request');
const {what} = require ('./utils');

// The feed of the 100 releases a page can have is around 1 MB, mostly
// release notes, so this is generous.
//
const limit = 4 * 1024 * 1024;

// Return the releases to show from the GitHub release feed (the JSON of
// GET /repos/<owner>/<name>/releases), at most count of them, newest first
// as GitHub returns them. Each is {tag, date, notes_url, download_url},
// the latter pointing to the asset with the name asset, or to the release
// page if there is none. Throw if the feed isn't what we expect or has
// nothing to show.
//
// Note that the URLs end up in href attributes. They are escaped there,
// but an escaped javascript: URL is still a javascript: URL, so we only
// take https ones.
//
function select (feed, count, asset)
{
  if (!Array.isArray (feed))
    throw new Error ('release feed is not a list of releases');

  const https = (u) => typeof u === 'string' && /^https:\/\/\S+$/.test (u);
  const r = [];

  for (const e of feed)
  {
    if (r.length === count)
      break;

    if (typeof e !== 'object' || e === null || e.draft || e.prerelease)
      continue;

    const {tag_name: tag, published_at: published, html_url: notes} = e;

    if (typeof tag !== 'string' || tag === '')
      throw new Error ('release without tag_name in release feed');

    if (typeof published !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}T/.test (published))
      throw new Error (`release ${tag} has invalid published_at value`);

    if (!https (notes))
      throw new Error (`release ${tag} has invalid html_url value`);

    const a = (Array.isArray (e.assets) ? e.assets : [])
      .find ((x) => x?.name === asset && https (x.browser_download_url));

    r.push ({tag,
             date: published.slice (0, 10),
             notes_url: notes,
             download_url: a !== undefined ? a.browser_download_url : notes});
  }

  if (r.length === 0)
    throw new Error ('no releases to show in release feed');

  return r;
}

async function load ()
{
  const file = nconf.get ('releases:file');
  let feed;

  if (file !== '')
    feed = JSON.parse (await fs.promises.readFile (file, 'utf8'));
  else
  {
    // Ask for more than we show, since some of them may be drafts or
    // prereleases, but never for more than the 100 a page can have.
    //
    const u = new URL (`repos/${nconf.get ('releases:repository')}/releases`,
                       nconf.get ('releases:url'));

    u.searchParams.set ('per_page',
                        String (Math.min (nconf.get ('releases:count') * 4,
                                          100)));

    const headers = {'Accept': 'application/vnd.github+json',
                     'X-GitHub-Api-Version': '2022-11-28'};

    if (nconf.get ('releases:token') !== '')
      headers['Authorization'] = 'Bearer ' + nconf.get ('releases:token');

    feed = await fetch_json (u.href, {timeout: nconf.get ('releases:timeout'),
                                      limit,
                                      headers});
  }

  return select (feed,
                 nconf.get ('releases:count'),
                 nconf.get ('releases:asset'));
}

let releases = null;

// Set up the cache. A release archive from a day ago is as good as a fresh
// one, which is why we revalidate in the background for that long, and a
// week-old one is still better than none while GitHub is down.
//
function init ()
{
  releases = new cache (load, {
    ttl: nconf.get ('releases:ttl'),
    revalidate: 24 * 3600 * 1000,
    stale_if_error: 7 * 24 * 3600 * 1000,
    retry: 60 * 1000,
    failed: (e) => winston.warn (
      'unable to refresh release archive: ' + what (e),
      {infos: ['keeping the archive from ' +
               Math.round (releases.age () / 60000) + ' minute(s) ago']})});
}

function get ()
{
  return releases.get ();
}

function version ()
{
  return releases.version ();
}

module.exports = {select, init, get, version};
