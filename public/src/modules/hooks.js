// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The client's hooks, the same as NodeBB's modules/hooks: a hook is a name
// (action:ajaxify.end) and the functions registered for it, which fire()
// calls with the hook's data.
//
// Only the action hooks are here, which is all we use: the listeners are
// called in the order they registered, synchronously, and what they
// return is ignored. A listener that throws is reported and doesn't stop
// the others, since whatever it was doing has nothing to do with them.
//

const listeners = new Map ();

export function on (name, f)
{
  let fs = listeners.get (name);

  if (fs === undefined)
    listeners.set (name, fs = new Set ());

  fs.add (f);
}

export function off (name, f)
{
  listeners.get (name)?.delete (f);
}

export function fire (name, data)
{
  // Note that we iterate over a copy, so that a listener may unregister
  // itself (or another) while we are at it.
  //
  for (const f of [...listeners.get (name) ?? []])
  {
    try
    {
      f (data);
    }
    catch (e)
    {
      console.error (`hook ${name}:`, e);
    }
  }
}
