<!--
  The homepage. The elements with data-reveal come in as they scroll into
  view (see public/src/client/home.js), and the stylesheet only hides them
  once the script has said it will (html.motion), so that without the
  script, or with reduced motion, they are simply there.
-->
<section class="home-hero theme-dark" id="download" data-hero aria-labelledby="home-heading">
<div class="home-hero-body">
<h1 class="wordmark" id="home-heading" translate="no" data-intro>IW4<span>x</span></h1>
<p class="home-hero-tagline" data-intro>{{tx("home:hero.tagline")}}</p>
<div class="home-hero-actions" data-intro>
<a class="btn btn-accent" href="https://docs.iw4x.io/get-started/quickstart/" aria-describedby="download-note">{{tx("home:hero.download")}}</a>
<a class="btn btn-outline" href="https://docs.iw4x.io/">{{tx("global:documentation")}}</a>
<a class="btn btn-outline" href="https://forum.iw4x.io/">{{tx("global:forum")}}</a>
</div>
<p class="home-hero-note" id="download-note" data-intro>{{tx("home:hero.note")}}</p>
<nav class="home-hero-community" aria-labelledby="community-label" data-intro>
<span class="visually-hidden" id="community-label">{{tx("home:hero.community")}}</span>
<ul>
<li><a href="https://discord.com/invite/pV2qJscTXf"><!-- IMPORT partials/icons/discord.tpl --><span>Discord</span></a></li>
<li><a href="https://github.com/iw4x"><!-- IMPORT partials/icons/github.tpl --><span>GitHub</span></a></li>
</ul>
</nav>
</div>
<a class="home-hero-cue" href="#about" data-intro><span>{{tx("home:hero.about")}}</span><!-- IMPORT partials/icons/chevron-down.tpl --></a>
</section>

<section class="section section-center" id="about" aria-labelledby="about-heading">
<div class="section-body">
<header data-reveal>
<h2 class="heading" id="about-heading">{{tx("home:about.heading")}}</h2>
<p class="lead">{{tx("home:about.lead")}}</p>
</header>
<ul class="features">
<li data-reveal><!-- IMPORT partials/icons/servers.tpl --><h3>{{tx("home:about.servers.heading")}}</h3><p>{{tx("home:about.servers.text")}}</p></li>
<li data-reveal><!-- IMPORT partials/icons/friends.tpl --><h3>{{tx("home:about.friends.heading")}}</h3><p>{{tx("home:about.friends.text")}}</p></li>
<li data-reveal><!-- IMPORT partials/icons/mods.tpl --><h3>{{tx("home:about.mods.heading")}}</h3><p>{{tx("home:about.mods.text")}}</p></li>
<li data-reveal><!-- IMPORT partials/icons/maps.tpl --><h3>{{tx("home:about.maps.heading")}}</h3><p>{{tx("home:about.maps.text")}}</p></li>
</ul>
</div>
</section>

<section class="section section-center" id="get-started" aria-labelledby="get-started-heading">
<div class="section-body guides">
<h2 class="heading" id="get-started-heading" data-reveal>{{tx("home:start.heading")}}</h2>
<div class="guide" id="install" data-reveal>
<!-- IMPORT partials/icons/install.tpl -->
<h3>{{tx("home:start.install.heading")}}</h3>
<p>{{tx("home:start.install.text")}}</p>
<a class="link" href="https://docs.iw4x.io/get-started/quickstart/">{{tx("home:start.install.link")}}</a>
</div>
<div class="guide" id="hosting" data-reveal>
<!-- IMPORT partials/icons/host.tpl -->
<h3>{{tx("home:start.host.heading")}}</h3>
<p>{{tx("home:start.host.text")}}</p>
<a class="link" href="https://docs.iw4x.io/hosting/server-hosting/">{{tx("home:start.host.link")}}</a>
</div>
</div>
</section>

<!--
  The answers open and close with an animation (see client/home.js), which
  still leaves the opening and closing to the details element itself, so
  that find in page and a reader without the script get the same answers.
-->
<section class="section" id="help" aria-labelledby="help-heading">
<div class="section-body">
<h2 class="heading text-center" id="help-heading" data-reveal>{{tx("home:help.heading")}}</h2>
<div class="faq" data-reveal>
<details><summary><span>{{tx("home:help.own.question")}}</span><!-- IMPORT partials/icons/plus.tpl --></summary><div class="faq-answer"><p>{{tx("home:help.own.answer")}}</p></div></details>
<details><summary><span>{{tx("home:help.start.question")}}</span><!-- IMPORT partials/icons/plus.tpl --></summary><div class="faq-answer"><p>{{tx("home:help.start.answer")}}</p></div></details>
<details><summary><span>{{tx("home:help.support.question")}}</span><!-- IMPORT partials/icons/plus.tpl --></summary><div class="faq-answer"><p>{{tx("home:help.support.answer")}}</p></div></details>
</div>
</div>
</section>

<section class="section" id="releases" aria-labelledby="releases-heading">
<div class="section-body">
<header class="text-center" data-reveal>
<h2 class="heading" id="releases-heading">{{tx("home:releases.heading")}}</h2>
<p class="lead">{{tx("home:releases.lead")}}</p>
</header>
{{{ if releases_failed }}}
<div class="notice" data-reveal>
<p>{{tx("home:releases.unavailable")}}</p>
<a class="link" href="https://github.com/iw4x/iw4x-client/releases">{{tx("home:releases.github")}}</a>
</div>
{{{ else }}}
<ul class="releases">
{{{ each releases }}}
<li data-reveal>
<p><span class="releases-tag" translate="no">{./tag}</span><time datetime="{./date}">{./date_text}</time></p>
<div class="releases-actions">
<a class="btn btn-outline btn-sm" href="{./notes_url}">{{tx("home:releases.changelog")}}</a>
<a class="btn btn-accent btn-sm" href="{./download_url}">{{tx("home:releases.download")}}</a>
</div>
</li>
{{{ end }}}
</ul>
{{{ end }}}
</div>
</section>
