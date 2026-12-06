// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const {pre, assert} = require ('../public/src/modules/contract.common');

// A value fetched from somewhere slow and unreliable (GitHub, the master
// server), kept for a while and refreshed behind the reader's back.
//
// A copy younger than ttl is returned as is. An older one is still
// returned at once as long as it is younger than ttl plus revalidate, but
// it also starts a refresh in the background, so that the reader after
// this one gets a fresh copy. Past that we wait for the refresh, since a
// copy that old is probably wrong, and if the refresh fails, then we fall
// back to the old copy for as long as it is younger than ttl plus
// stale_if_error. Only once even that is over do we let the failure
// through.
//
// Note that there is only ever one refresh in flight: everybody who asks
// in the meantime waits for the same one. Without this, a page that is
// popular right when the copy expires would send a request upstream for
// every reader.
//
// Also note that a failed refresh is not retried for retry milliseconds,
// during which the failure is returned (or the old copy served) without
// asking again. Otherwise, with the upstream down and nothing cached, we
// would fetch on every request, which is exactly the load that is likely
// to keep it down.
//
class cache
{
  #load;
  #ttl;
  #revalidate;
  #stale_if_error;
  #retry;
  #now;
  #failed;

  #value = undefined;
  #time = null;          // When #value was loaded, null if never.
  #version = 0;          // Incremented with each load.
  #pending = null;       // The refresh in flight, if any.
  #failure = null;       // The last refresh's exception, if it failed.
  #failure_time = 0;     // When it failed.

  // Load is the function that fetches the value, returning a promise. The
  // durations are in milliseconds. Now and failed (called with each new
  // failure while an old copy is served) are optional, the former mostly
  // for the tests.
  //
  constructor (load, {ttl,
                      revalidate = 0,
                      stale_if_error = 0,
                      retry = 0,
                      now = Date.now,
                      failed = () => {}})
  {
    pre (typeof load === 'function');
    pre (ttl > 0 && revalidate >= 0 && stale_if_error >= 0 && retry >= 0);

    this.#load = load;
    this.#ttl = ttl;
    this.#revalidate = revalidate;
    this.#stale_if_error = stale_if_error;
    this.#retry = retry;
    this.#now = now;
    this.#failed = failed;
  }

  // Return the value, refreshing it first if it is too old (see above).
  // Throw the refresh's exception if there is no copy that we may return
  // instead.
  //
  async get ()
  {
    assert (this.#valid ());

    const age = this.age ();

    if (age !== null && age < this.#ttl)
      return this.#value;

    // If the copy is stale but not too stale, then serve it and refresh in
    // the background, unless we are backing off from a failure, in which
    // case the refresh would only fail again.
    //
    if (age !== null && age < this.#ttl + this.#revalidate)
    {
      if (!this.#backing_off ())
        this.refresh ().catch ((e) => this.#failed (e));

      return this.#value;
    }

    // Otherwise, wait for the refresh. Note that a failure we are backing
    // off from has already been reported, so we only report the one of a
    // refresh that we have just made.
    //
    const backing_off = this.#backing_off ();

    try
    {
      if (backing_off)
        throw this.#failure;

      return await this.refresh ();
    }
    catch (e)
    {
      if (age === null || this.age () >= this.#ttl + this.#stale_if_error)
        throw e;

      if (!backing_off)
        this.#failed (e);

      return this.#value;
    }
  }

  // Return the age of the copy in milliseconds, or null if there is none.
  //
  age ()
  {
    return this.#time !== null ? this.#now () - this.#time : null;
  }

  // Return the number of times a value has been loaded, which changes
  // exactly when the value does and so can key whatever is derived from it
  // (see the render cache in middleware/render.js).
  //
  version ()
  {
    return this.#version;
  }

  // Start a refresh, unless one is already in flight, and return it.
  //
  refresh ()
  {
    if (this.#pending === null)
    {
      this.#pending = (async () =>
      {
        try
        {
          const v = await this.#load ();

          this.#value = v;
          this.#time = this.#now ();
          this.#version++;
          this.#failure = null;

          return v;
        }
        catch (e)
        {
          this.#failure = e;
          this.#failure_time = this.#now ();
          throw e;
        }
        finally
        {
          this.#pending = null;
        }
      }) ();
    }

    return this.#pending;
  }

  // Return true if the last refresh failed less than retry milliseconds
  // ago.
  //
  #backing_off ()
  {
    return this.#failure !== null &&
           this.#now () - this.#failure_time < this.#retry;
  }

  // Return true if the invariant holds: there is no value without a load
  // time and no failure without a failure time.
  //
  #valid ()
  {
    return (this.#time !== null || this.#value === undefined) &&
           (this.#failure === null || this.#failure_time !== 0);
  }
}

module.exports = {cache};
