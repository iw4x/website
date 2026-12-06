// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const pkg = require ('../package.json');

const user_agent = `iw4x-website/${pkg.version}`;

// Fetch the JSON document at url and return it parsed. Throw if the
// request fails, takes longer than timeout milliseconds, answers with
// anything but 2xx, sends more than limit bytes, or isn't JSON.
//
// The limit is there since the response is from somebody else and ends up
// in our memory: we refuse a Content-Length over it before reading
// anything, and count while reading since the header may be missing or
// lie.
//
async function fetch_json (url, {timeout, limit, headers = {}})
{
  const r = await fetch (url, {
    headers: {'User-Agent': user_agent,
              'Accept': 'application/json',
              ...headers},
    signal: AbortSignal.timeout (timeout)});

  if (!r.ok)
  {
    await r.body?.cancel ();
    throw new Error (`unexpected HTTP status ${r.status}`);
  }

  const n = Number (r.headers.get ('content-length'));

  if (n > limit)
  {
    await r.body?.cancel ();
    throw new Error (`response of ${n} bytes exceeds limit of ${limit}`);
  }

  const chunks = [];
  let size = 0;

  for await (const c of r.body ?? [])
  {
    size += c.length;

    if (size > limit)
      throw new Error (`response exceeds limit of ${limit} bytes`);

    chunks.push (c);
  }

  try
  {
    return JSON.parse (Buffer.concat (chunks).toString ('utf8'));
  }
  catch (e)
  {
    throw new Error ('invalid JSON in response', {cause: e});
  }
}

module.exports = {fetch_json, user_agent};
