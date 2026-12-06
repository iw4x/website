// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The server's utilities: the shared ones (public/src/utils.common.js),
// the same as NodeBB's src/utils.js, plus a few that only make sense here.
//

const common = require ('../public/src/utils.common');

// Return the description of an exception for a diagnostic: its message,
// followed by those of its causes, cleaned up the way build2 prints them
// (no trailing period, lowercase start unless it is an acronym).
//
// The causes matter for the errors of fetch(), whose message is merely
// "fetch failed" with the actual reason (ECONNREFUSED, a certificate
// problem) in the cause.
//
function what (e)
{
  let r = '';

  for (let x = e; x != null; x = x.cause)
  {
    const m = x instanceof Error ? x.message : String (x);

    if (m !== '' && !r.includes (m))
      r += (r !== '' ? ': ' : '') + m;
  }

  r = r.replace (/\.$/, '');

  return /^[A-Z][a-z]/.test (r) ? r[0].toLowerCase () + r.slice (1) : r;
}

// Return a promise for the value of p, or for null if it takes longer than
// ms milliseconds. Note that p carries on regardless.
//
function within (p, ms)
{
  let timer;

  const timeout = new Promise ((resolve) =>
  {
    timer = setTimeout (() => resolve (null), ms);
  });

  return Promise.race ([p, timeout]).finally (() => clearTimeout (timer));
}

module.exports = {...common, what, within};
