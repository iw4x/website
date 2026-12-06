// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

// res.render(), the same as NodeBB's processRender: a page controller
// passes its template and data, and we answer with the data as JSON if
// this is the API twin of the page (/api/..., see routes/helpers.js), or
// otherwise with the page itself, which is header.tpl, the template, and
// footer.tpl rendered with the data and joined.
//
// What we add to NodeBB's is a cache of the finished responses. A page is
// a function of its template, its language, and its data, and the data
// changes far less often than it is asked for (the release archive every
// few minutes at most, the server list every few seconds). So we key each
// response with a hash of all three and keep it rendered and compressed,
// with brotli and gzip, both done once. A request for a page we have then
// costs a hash and a write of the bytes the client accepts, and the hash
// doubles as the ETag, so a client that has the page gets a 304 without
// even that.
//

const crypto = require ('crypto');
const nconf = require ('nconf');
const zlib = require ('zlib');
const util = require ('util');

const languages = require ('../languages');
const cache_buster = require ('../meta/cache-buster');
const {pre} = require ('../../public/src/modules/contract.common');
const {json_script} = require ('../utils');

const brotli = util.promisify (zlib.brotliCompress);
const gzip = util.promisify (zlib.gzip);

// The responses we keep, by key, and the renders in flight, by key, so that
// readers who arrive while a page is being rendered wait for that render
// rather than start their own.
//
// The map doubles as the least recently used list: Map keeps the insertion
// order, so a hit moves its entry to the end and the oldest one is first in
// line to go. The bound is generous for a site of two pages per language,
// and is there to keep the memory bounded in case something we don't
// expect (say, a query string) makes the keys vary.
//
const capacity = 256;
const responses = new Map ();
const pending = new Map ();

function flush ()
{
  responses.clear ();
}

function remember (key, r)
{
  responses.set (key, r);

  if (responses.size > capacity)
    responses.delete (responses.keys ().next ().value);
}

// Return the response for the body (a string), compressed both ways.
//
// A page we keep is compressed as well as brotli and gzip can (quality 11
// and level 9), which for tens of kilobytes takes a few milliseconds, once
// per version of the data, and is well spent. One that we don't keep (see
// render()) is compressed for every request, so there we take the fast
// settings, which give up a few percent.
//
async function encode (key, type, body, best = true)
{
  const raw = Buffer.from (body);

  const [br, gz] = await Promise.all ([
    brotli (raw, {params: {
      [zlib.constants.BROTLI_PARAM_QUALITY]: best ? 11 : 4,
      [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length}}),
    gzip (raw, {level: best ? 9 : 4})]);

  return {type,
          etag: '"' + key.slice (0, 27) + '"',
          raw,
          br: br.length < raw.length ? br : null,
          gz: gz.length < raw.length ? gz : null};
}

// Return the response with the key, making it with make() (which returns a
// promise for {type, body}) unless we have it or it is being made. If keep
// is false, then make it regardless and don't keep it.
//
async function cached (key, make, keep = true)
{
  if (!keep)
  {
    const {type, body} = await make ();
    return encode (key, type, body, false);
  }

  const r = responses.get (key);

  if (r !== undefined)
  {
    responses.delete (key);
    responses.set (key, r);
    return r;
  }

  let p = pending.get (key);

  if (p === undefined)
  {
    p = (async () =>
    {
      try
      {
        const {type, body} = await make ();
        const x = await encode (key, type, body);

        remember (key, x);
        return x;
      }
      finally
      {
        pending.delete (key);
      }
    }) ();

    pending.set (key, p);
  }

  return p;
}

// Send the response, as the encoding that the client prefers among those we
// have, or as 304 if the client already has it.
//
function send (req, res, r)
{
  res.set ('Content-Type', r.type);
  res.set ('ETag', r.etag);
  res.vary ('Accept-Encoding');

  if (!res.get ('Cache-Control'))
    res.set ('Cache-Control', 'public, max-age=0, must-revalidate');

  if (res.statusCode === 200 && req.fresh)
    return res.status (304).end ();

  const e = req.acceptsEncodings (['br', 'gzip', 'identity']);
  const b = e === 'br' && r.br !== null   ? r.br :
            e === 'gzip' && r.gz !== null ? r.gz :
                                            null;

  if (b !== null)
    res.set ('Content-Encoding', e);

  res.end (req.method === 'HEAD' ? undefined : (b ?? r.raw));
}

// Return the hash that keys a response.
//
function hash (...parts)
{
  const h = crypto.createHash ('sha256');

  for (const p of parts)
    h.update (p).update ('\0');

  return h.digest ('base64url');
}

// The assets that every page loads, with the cache buster in their URLs
// (see meta/cache-buster.js).
//
function assets (lang)
{
  const v = '?v=' + cache_buster.read ();

  return {css: '/assets/client.css' + v,
          js: '/assets/client.min.js' + v,
          i18n: `/assets/language/${lang}/client.js` + v,
          font: '/assets/fonts/latin.woff2'};
}

// Render the template with the data into a string, through Express and the
// view engine (see webserver.js).
//
function render_template (app, template, data)
{
  return new Promise ((resolve, reject) =>
  {
    app.render (template, data, (e, s) => e != null ? reject (e) : resolve (s));
  });
}

async function render (req, res, template, data)
{
  pre (typeof template === 'string' && template !== '');

  const lang = res.locals.lang ?? languages.default_language;

  // The data of the page, which is also what ajaxify gets from the API
  // twin of the page (see public/src/ajaxify.js), along with what NodeBB
  // adds to every page: the template's name (both as a value and as a
  // flag that the templates test) and the page's URL.
  //
  const page = {description: 'global:description',
                ...data,
                lang,
                template: {name: template, [template]: true},
                url: req.path.replace (/^\/api(?=\/|$)/, '') || '/'};

  const json = JSON.stringify (page);

  // Only keep the pages that we answer with 200. The others (the 404 page,
  // the error page) carry the path they were asked for, so anybody could
  // make us render and keep a new one with every request, pushing out the
  // pages that matter and costing us a best-quality compression each time.
  //
  const keep = res.statusCode === 200;

  if (res.locals.is_api)
  {
    const r = await cached (hash ('api', json), async () =>
      ({type: 'application/json; charset=utf-8', body: json}), keep);

    return send (req, res, r);
  }

  const a = assets (lang);

  // Tell the browser about the assets before we even look at the page, so
  // that it starts fetching them while we render (103 Early Hints). Note
  // that a browser or proxy that doesn't know 103 ignores it.
  //
  res.writeEarlyHints ({
    link: [`<${a.css}>; rel=preload; as=style`,
           `<${a.font}>; rel=preload; as=font; type="font/woff2"; crossorigin`,
           `<${a.i18n}>; rel=preload; as=script`,
           `<${a.js}>; rel=preload; as=script`]});

  const r = await cached (hash ('html', template, lang, a.js, json), async () =>
  {
    const config = {asset_base_url: '/assets',
                    cache_buster: cache_buster.read (),
                    lang};

    // Pages that aren't 200 aren't to be indexed.
    //
    const d = {...page,
               _i18n: languages.dictionary (lang),
               _assets: a,
               _noindex: !keep,
               _canonical: nconf.get ('url') + page.url,
               _config_json: json_script (config),
               _ajaxify_json: json_script (page)};

    const app = req.app;
    const [header, content, footer] = await Promise.all ([
      render_template (app, 'header', d),
      render_template (app, template, d),
      render_template (app, 'footer', d)]);

    return {type: 'text/html; charset=utf-8',
            body: header + content + footer};
  }, keep);

  send (req, res, r);
}

// Note that a failure goes to failed, next() by default. The error handler
// passes its own (see controllers/errors.js), since passing the failure of
// rendering the error page back to itself would never end.
//
function process_render (req, res, next)
{
  res.render = (template, data = {}, failed = next) =>
  {
    render (req, res, template, data).catch (failed);
  };

  next ();
}

module.exports = {process_render, flush};
