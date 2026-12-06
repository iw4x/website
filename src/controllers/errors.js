// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The error handler, the same as NodeBB's handleErrors: the 500 page for a
// reader, the 500 data for ajaxify, and the stack in the log.
//
// An error that Express attaches a 4xx status to (a malformed URL, say) is
// the client's and not ours, so it gets that status, the same page with
// the client's wording, and nothing in the log above a trace.
//

const winston = require ('winston');

const languages = require ('../languages');
const {what} = require ('../utils');

// Note that the four parameters are what makes Express take this for an
// error handler, so next has to stay even though we never call it.
//
// eslint-disable-next-line no-unused-vars
function handle_errors (err, req, res, next)
{
  const status = Number.isInteger (err.status) &&
                 err.status >= 400 && err.status < 500 ? err.status : 500;

  if (status === 500)
    winston.error (`unable to serve ${req.method} ${req.originalUrl}: ` +
                   what (err),
                   {infos: err.stack ? [err.stack] : []});
  else
    winston.debug (`rejected ${req.method} ${req.originalUrl}: ` + what (err));

  // If we have already started sending, then all we can do is cut the
  // response short, so that the client at least knows it is incomplete.
  //
  if (res.headersSent)
    return req.socket.destroy ();

  res.status (status);
  res.set ('Cache-Control', 'no-store');

  res.locals.lang ??= languages.default_language;

  // Rendering the error page can fail too (say, the templates are gone),
  // in which case we fall back to text rather than come back here.
  //
  const failed = (e) =>
  {
    winston.error ('unable to render error page: ' + what (e));

    if (!res.headersSent)
      res.type ('text').send (status === 500 ? 'internal server error'
                                             : 'bad request');
  };

  res.render ('500', {title: 'global:error.title', client: status !== 500},
              failed);
}

module.exports = {handle_errors};
