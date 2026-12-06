// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The dictionaries that the templates translate with, one per language,
// as meta/languages.js builds them into build/public/language/<lang>/.
//

const fs = require ('fs');
const path = require ('path');

const {paths} = require ('./constants');

const default_language = 'en';

let dictionaries = new Map ();

// Load the dictionaries. Throw if they haven't been built or the default
// language is missing.
//
function init ()
{
  const dir = path.join (paths.build_public, 'language');
  const r = new Map ();

  for (const l of fs.readdirSync (dir, {withFileTypes: true}))
  {
    if (l.isDirectory ())
    {
      r.set (l.name, JSON.parse (
        fs.readFileSync (path.join (dir, l.name, 'full.json'), 'utf8')));
    }
  }

  if (!r.has (default_language))
    throw new Error (`no ${default_language} language in ${dir}`);

  dictionaries = r;
}

// Return the published languages, the default first.
//
function list ()
{
  return [default_language,
          ...[...dictionaries.keys ()].filter ((l) => l !== default_language)
             .sort ()];
}

function has (l)
{
  return dictionaries.has (l);
}

// Return the dictionary of the language, {namespace: {key: string}}.
//
function dictionary (l)
{
  return dictionaries.get (l) ?? dictionaries.get (default_language);
}

module.exports = {default_language, init, list, has, dictionary};
