// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The cache buster, the same as NodeBB's: a random value written by each
// build and appended to the URLs of the assets that keep their names
// across builds (client.min.js, client.css, the language files) as ?v=.
// That is what lets us cache them forever (see middleware/headers.js) and
// still have browsers pick up a new build at once.
//
// Note that webpack's chunks don't need it, since their names carry a hash
// of their content.
//

const fs = require ('fs');
const path = require ('path');
const crypto = require ('crypto');

const {paths} = require ('../constants');

const file = path.join (paths.build, 'cache-buster');

let value = null;

function write ()
{
  value = crypto.randomBytes (6).toString ('hex').slice (0, 11);
  fs.mkdirSync (paths.build, {recursive: true});
  fs.writeFileSync (file, value);
}

// Return the value of the last build. If there is none (say, a bare
// checkout running from the development loop's first build), then make
// one up, which is as good as any.
//
function read ()
{
  if (value === null)
  {
    try
    {
      value = fs.readFileSync (file, 'utf8').trim ();
    }
    catch
    {
      value = crypto.randomBytes (6).toString ('hex').slice (0, 11);
    }
  }

  return value;
}

module.exports = {write, read};
