// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const winston = require ('winston');

const languages = require ('../languages');
const releases = require ('../releases');
const {what} = require ('../utils');

async function get (req, res)
{
  const lang = languages.default_language;

  // The homepage without the release archive is still the homepage, so if
  // there is no archive to show (GitHub is down and there is no copy to
  // fall back to), then we say so in its place. The failure was already
  // logged when it happened, so here it only gets a trace.
  //
  let rs = null;

  try
  {
    rs = await releases.get ();
  }
  catch (e)
  {
    winston.debug ('no release archive to show: ' + what (e));
  }

  const date = new Intl.DateTimeFormat (lang, {dateStyle: 'long',
                                               timeZone: 'UTC'});

  res.render ('home', {
    title: 'home:title',
    description: 'global:description',
    releases: rs?.map ((r) => ({...r,
                                date_text: date.format (new Date (r.date))})),
    releases_failed: rs === null});
}

module.exports = {get};
