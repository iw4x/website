// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

// The bundle's entry point, the same as NodeBB's client.js.
//
// The bundle is deferred (see header.tpl), so by the time it runs the
// document is parsed and there is no need to wait for DOMContentLoaded.
//

import {load} from './app';

load ();
