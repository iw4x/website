// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// Configuration and diagnostics, set up before anything else runs, the
// same as NodeBB's prestart.js.
//

const nconf = require ('nconf');
const winston = require ('winston');

const pkg = require ('../package.json');
const {paths} = require ('./constants');

// The configuration options, their defaults, and how we read them.
//
// An option can come from the command line, the environment (with nested
// keys written as servers__url), or config.json. The first two give us
// strings where config.json gives us JSON values, so every option goes
// through its parser, which accepts both and returns the one form the rest
// of the code expects, or throws if it can't.
//
const options =
[
  // The origin of every absolute URL we write: the canonical and alternate
  // links, the sitemap, and robots.txt.
  //
  {key: 'url',                 value: 'http://localhost:4567',
   parse: parse_origin},

  {key: 'port',                value: 4567,          parse: parse_port},
  {key: 'bind_address',        value: '0.0.0.0',     parse: parse_string},

  // What Express calls trust proxy, with the same values. Leave it false
  // unless a reverse proxy in front of us overwrites X-Forwarded-For,
  // since otherwise anybody can claim to be anybody.
  //
  {key: 'trust_proxy',         value: false,         parse: parse_trust_proxy},

  {key: 'log-level',           value: 'info',        parse: parse_level},
  {key: 'hsts',                value: true,          parse: parse_boolean},

  // The server list (see servers.js).
  //
  {key: 'servers:url',
   value: 'https://master.iw4x.io/v1/servers/iw4x?protocol=153',
   parse: parse_http_url},
  {key: 'servers:ttl',         value: 10,            parse: parse_seconds},
  {key: 'servers:timeout',     value: 10,            parse: parse_seconds},

  // The release archive (see releases.js). The token is optional and only
  // raises the GitHub rate limit, and the file replaces GitHub altogether
  // (the tests use it).
  //
  {key: 'releases:repository', value: 'iw4x/iw4x-client',
   parse: parse_repository},
  {key: 'releases:url',        value: 'https://api.github.com',
   parse: parse_http_url},
  {key: 'releases:count',      value: 5,             parse: parse_count},
  {key: 'releases:asset',      value: 'iw4x.dll',    parse: parse_string},
  {key: 'releases:token',      value: '',            parse: parse_text},
  {key: 'releases:file',       value: '',            parse: parse_text},
  {key: 'releases:ttl',        value: 600,           parse: parse_seconds},
  {key: 'releases:timeout',    value: 10,            parse: parse_seconds}
];

function parse_string (v)
{
  if (typeof v !== 'string' || v === '')
    throw new Error ('expected non-empty string');

  return v;
}

function parse_text (v)
{
  if (typeof v !== 'string')
    throw new Error ('expected string');

  return v;
}

function parse_integer (v, min, max)
{
  const n = typeof v === 'number'                        ? v         :
            typeof v === 'string' && /^[0-9]+$/.test (v) ? Number (v) :
                                                           NaN;

  if (!Number.isInteger (n) || n < min || n > max)
    throw new Error (`expected integer between ${min} and ${max}`);

  return n;
}

function parse_port (v)
{
  return parse_integer (v, 0, 65535);
}

function parse_count (v)
{
  return parse_integer (v, 1, 100);
}

// Return the duration in milliseconds. We take seconds, since that is what
// one thinks in when writing a TTL by hand.
//
function parse_seconds (v)
{
  return parse_integer (v, 1, 86400) * 1000;
}

function parse_boolean (v)
{
  if (v === true || v === 1 || v === '1' || v === 'true')
    return true;

  if (v === false || v === 0 || v === '0' || v === 'false')
    return false;

  throw new Error ('expected true or false');
}

function parse_trust_proxy (v)
{
  if (typeof v === 'boolean' || v === 'true' || v === 'false')
    return parse_boolean (v);

  if (typeof v === 'number' || /^[0-9]+$/.test (v))
    return parse_integer (v, 0, 16);

  return parse_string (v);
}

function parse_level (v)
{
  if (!Object.hasOwn (winston.config.npm.levels, v))
    throw new Error ('expected one of ' +
                     Object.keys (winston.config.npm.levels).join (', '));

  return v;
}

function parse_http_url (v)
{
  let u;

  try
  {
    u = new URL (parse_string (v));
  }
  catch
  {
    throw new Error ('expected URL');
  }

  if (u.protocol !== 'http:' && u.protocol !== 'https:')
    throw new Error ('expected http or https URL');

  return u.href;
}

// Return the origin, that is, the URL without the trailing slash, which is
// how we glue paths to it.
//
function parse_origin (v)
{
  const u = new URL (parse_http_url (v));

  if (u.pathname !== '/' || u.search !== '' || u.hash !== '')
    throw new Error ('expected origin without path, query, or fragment');

  return u.origin;
}

function parse_repository (v)
{
  if (typeof v !== 'string' || !/^[\w.-]+\/[\w.-]+$/.test (v))
    throw new Error ('expected <owner>/<name>');

  return v;
}

// Set the value of the key with nested parts (servers:url) in the object
// that nconf.defaults() takes, which wants them nested.
//
function set_default (o, key, v)
{
  const ks = key.split (':');
  const last = ks.pop ();

  for (const k of ks)
    o = o[k] ??= {};

  o[last] = v;
}

// Replace the value of the key with its parsed form.
//
// The command line and the environment are read-only stores, which nconf
// consults before the others, as it does the overrides (which is how the
// tests configure us). So unless we let set() write to them as well, get()
// would keep returning the string that we have just parsed.
//
function set (key, v)
{
  const ss = [nconf.stores.overrides, nconf.stores.argv, nconf.stores.env]
    .filter ((s) => s !== undefined);

  for (const s of ss)
    s.readOnly = false;

  nconf.set (key, v);

  for (const s of ss)
    s.readOnly = true;
}

// Load the configuration file, if any, and verify every option. Throw if
// an option has an invalid value, naming it.
//
function load_config (file)
{
  nconf.file ({file});

  const defaults = {base_dir: paths.base_dir,
                    version: pkg.version,
                    isPrimary: true};

  for (const o of options)
    set_default (defaults, o.key, o.value);

  nconf.defaults (defaults);

  // The loader passes isPrimary as a string (see loader.js) and the PORT
  // that a container platform sets takes precedence over port, since
  // whoever sets it presumably knows.
  //
  set ('isPrimary', ['1', 1, 'true', true].includes (nconf.get ('isPrimary')));

  if (nconf.get ('PORT') !== undefined)
    set ('port', nconf.get ('PORT'));

  for (const o of options)
  {
    const v = nconf.get (o.key);
    let r;

    try
    {
      r = o.parse (v);
    }
    catch (e)
    {
      throw new Error (`invalid ${o.key} value '${v}': ${e.message}`,
                       {cause: e});
    }

    set (o.key, r);
  }

  set ('secure', nconf.get ('url').startsWith ('https:'));
}

// Write diagnostics the way build2 tools do, one record per line after its
// mark, with the info lines of the record (the infos member of the log
// entry, if any) following it:
//
//   error: unable to fetch release feed: unexpected HTTP status 503
//     info: keeping the release archive from 12 minute(s) ago
//
// There are no timestamps, since whatever runs us (podman, systemd)
// records the time of each line already. Note that everything goes to
// stderr, the same as diagnostics of any other program, and that request
// lines (the http level) have no mark.
//
const marks =
{
  error:   'error: ',
  warn:    'warning: ',
  info:    'info: ',
  http:    '',
  verbose: 'trace: ',
  debug:   'trace: ',
  silly:   'trace: '
};

function format (e)
{
  let r = marks[e.level] + e.message;

  for (const i of e.infos ?? [])
    r += '\n  info: ' + i;

  return r;
}

function setup_winston ()
{
  winston.configure ({
    level: nconf.get ('log-level'),
    format: winston.format.printf (format),
    transports: [
      new winston.transports.Console ({
        stderrLevels: Object.keys (winston.config.npm.levels)})]});
}

// Warn if the Node.js version is older than the one package.json asks for
// (of the >=X.Y.Z form).
//
function version_check ()
{
  const want = pkg.engines.node.replace (/^>=/, '').split ('.').map (Number);
  const have = process.versions.node.split ('.').map (Number);

  for (let i = 0; i !== 3; i++)
  {
    if (have[i] !== want[i])
    {
      if (have[i] < want[i])
        winston.warn (`node.js ${process.versions.node} is older than ` +
                      `${pkg.engines.node} required`);
      break;
    }
  }
}

module.exports = {load_config, setup_winston, version_check, format};
