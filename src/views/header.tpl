<!DOCTYPE html>
<!--
  The top of every page, up to and including the opening of #content, the
  same as the header.tpl of NodeBB's themes. Everything here stays when
  ajaxify moves to another page, which only replaces what is in #content
  (see public/src/ajaxify.js). So the header, the hero scene, and the
  footer are created once, and whatever differs between pages has to be
  updated from the page data: the title, the description, the links in
  the head, the body class, and the current navigation link.
-->
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{{tx(title)}}</title>
<meta name="description" content="{{tx(description)}}">
<meta name="application-name" content="IW4x">
<meta name="color-scheme" content="light dark">
<meta name="theme-color" content="#0a0a0a">
{{{ if _noindex }}}
<meta name="robots" content="noindex">
{{{ else }}}
<link rel="canonical" href="{_canonical}">
{{{ end }}}
<link rel="icon" href="/favicon.ico" sizes="any">
<!--
  The font, the stylesheet, and the scripts are also announced with 103
  Early Hints (see src/middleware/render.js), so by the time the browser
  gets here they are usually on their way already.
-->
<link rel="preload" href="{_assets.font}" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="{_assets.css}">
<!--
  The dictionary goes first since the bundle uses it as soon as it runs.
  Both are deferred, so they run in order once the document is parsed and
  never hold up its rendering.
-->
<script defer src="{_assets.i18n}"></script>
<script defer src="{_assets.js}"></script>
<!--
  What NodeBB puts in an inline script (var config = ...) we put here as
  JSON, which the browser doesn't execute, so the policy can forbid inline
  scripts altogether (see src/webserver.js). app.js reads it.
-->
<script type="application/json" id="config">{{_config_json}}</script>
</head>
<body class="page-{template.name}">
<a class="skip" href="#content">{{tx("global:skip")}}</a>
<!--
  The hero scene: the map that public/src/modules/hero draws behind the top
  of the page. It lies under the page rather than in it, so that it keeps
  drawing while ajaxify replaces the page, and its height follows the top
  of whichever page is showing (the element with data-hero).

  The two scrims keep the text on top readable: a darker pool behind the
  text, and a fade that darkens the top behind the header and turns into
  the page background at the bottom. Note that they are in #hero-scene and
  so fade in with the scene. Until then they would only lay the page
  background over itself, which should change nothing, but every pixel is
  rounded to the nearest of the few dark shades there are, and over the
  whole hero those roundings show as rings and stripes. Over the scene the
  picture hides them.
-->
<div class="hero theme-dark" id="hero" aria-hidden="true">
<div class="hero-scene" id="hero-scene">
<div class="hero-scrim hero-scrim-pool"></div>
<div class="hero-scrim hero-scrim-fade"></div>
</div>
</div>
<header class="site-header theme-dark" id="site-header">
<nav class="site-nav" aria-labelledby="site-nav-label">
<span class="visually-hidden" id="site-nav-label">{{tx("global:nav.label")}}</span>
<ul>
<li><a href="/" data-nav="home"{{{ if template.home }}} aria-current="page"{{{ end }}}>{{tx("global:nav.home")}}</a></li>
<li><a href="/servers" data-nav="servers"{{{ if template.servers }}} aria-current="page"{{{ end }}}>{{tx("global:nav.servers")}}</a></li>
<li><a href="https://forum.iw4x.io/">{{tx("global:forum.visit")}}</a></li>
<li><a href="/#releases">{{tx("global:nav.releases")}}</a></li>
</ul>
</nav>
</header>
<main id="content" tabindex="-1">
