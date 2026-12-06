// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// The health check, the same as NodeBB's /ping: 200 while we serve, and
// 503 once we are shutting down, so that a load balancer stops sending us
// requests before we stop accepting them (see start.js).
//

let open = true;

function ping (req, res)
{
  res.set ('Cache-Control', 'no-store');
  res.status (open ? 200 : 503).type ('text').send (open ? 'pong' : 'closing');
}

function close ()
{
  open = false;
}

module.exports = {ping, close};
