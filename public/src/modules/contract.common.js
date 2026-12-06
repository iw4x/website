// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Checks for bugs in our own code: a caller that didn't meet a function's
// requirements (pre()), a fact that our code relies on and that turned out
// not to hold (assert()), and a case that can't happen (unreachable()).
//
// Each of them throws contract_error, which tells whoever catches it that
// the program is wrong rather than its input. So the server answers with a
// 500 and logs the stack (see src/controllers/errors.js), and the tests can
// check that a misuse is caught. Input from outside (a request, a response
// from GitHub, the configuration) is never checked with these: there the
// bug, if any, is somebody else's, and it is reported as an ordinary error.
//
// The module is shared by the server and the client, the same as NodeBB's
// translator.common.js, which is why it doesn't use Node's assert. Note
// also that the checks are always on. They are cheap compared to the work
// they guard, and a check that costs enough to want turning off is
// probably a test.
//

class contract_error extends Error
{
  constructor (message)
  {
    super (message);
    this.name = 'contract_error';
  }
}

// Throw contract_error if the caller's requirement c doesn't hold.
//
function pre (c, message = 'precondition violated')
{
  if (!c)
    throw new contract_error (message);
}

// Throw contract_error if the fact c that our own code established doesn't
// hold.
//
function assert (c, message = 'assertion failed')
{
  if (!c)
    throw new contract_error (message);
}

// Throw contract_error for a value that no case handles, say, in the
// default branch of a switch over every kind there is. The value goes into
// the message since it is usually the first thing one wants to know.
//
function unreachable (v)
{
  throw new contract_error ('unreachable: unexpected value ' +
                            JSON.stringify (v));
}

module.exports = {contract_error, pre, assert, unreachable};
