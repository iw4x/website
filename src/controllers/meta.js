// Copyright (c) the IW4x authors.
// SPDX-License-Identifier: GPL-3.0-or-later

'use strict';

const nconf = require ('nconf');

const pages = ['/', '/servers'];

function robots (req, res)
{
  res.set ('Cache-Control', 'public, max-age=86400');
  res.type ('text').send ('User-agent: *\nDisallow: /api/\n\n' +
                          `Sitemap: ${nconf.get ('url')}/sitemap.xml\n`);
}

function sitemap (req, res)
{
  const url = nconf.get ('url');

  let r = '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n';

  for (const p of pages)
    r += `<url><loc>${url}${p}</loc></url>\n`;

  res.set ('Cache-Control', 'public, max-age=86400');
  res.type ('application/xml').send (r + '</urlset>\n');
}

module.exports = {robots, sitemap};
