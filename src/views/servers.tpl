<!--
  The server list.

  The whole list is in the page, rendered here, with the rows that the
  initial filter leaves out already hidden. The script (client/servers.js)
  then filters and sorts by hiding and moving these same rows, without
  rendering anything, and only renders when a refresh brings a new list,
  and then only the rows (the servers block below).

  The filters are outside the table, rather than in its column headers, so
  that a screen reader doesn't read them out with every header. They apply
  as they change, so the form never submits.
-->
<header class="servers-hero theme-dark" data-hero>
<div class="servers-hero-body">
<h1 class="heading heading-lg" id="servers-heading" data-intro>{{tx("servers:heading")}}</h1>
<p class="lead" data-intro>{{tx("servers:lead")}}</p>
</div>
</header>

<section class="servers" aria-labelledby="servers-heading">
<div class="section-body">
<form class="servers-filters" id="servers-filters" role="search" aria-labelledby="servers-filters-label" data-intro>
<span class="visually-hidden" id="servers-filters-label">{{tx("servers:filters.label")}}</span>
<div class="field field-wide">
<label for="servers-search">{{tx("servers:filters.search")}}</label>
<input id="servers-search" name="search" type="search" autocomplete="off" spellcheck="false" aria-describedby="servers-search-hint" disabled>
<span class="field-hint" id="servers-search-hint">{{tx("servers:filters.search.hint")}}</span>
</div>
<div class="field">
<label for="servers-mode">{{tx("servers:filters.mode")}}</label>
<select id="servers-mode" name="mode" disabled>
<option value="">{{tx("servers:filters.mode.all")}}</option>
{{{ each modes }}}
{{{ if ./key }}}
<option value="{./value}">{{tx(./key)}}</option>
{{{ else }}}
<option value="{./value}" translate="no">{./label}</option>
{{{ end }}}
{{{ end }}}
</select>
</div>
<div class="field">
<label for="servers-show">{{tx("servers:filters.show")}}</label>
<select id="servers-show" name="show" disabled>
<option value="players">{{tx("servers:filters.show.players")}}</option>
<option value="bots">{{tx("servers:filters.show.bots")}}</option>
<option value="all">{{tx("servers:filters.show.all")}}</option>
</select>
</div>
<noscript><p class="field-hint servers-noscript">{{tx("servers:filters.noscript")}}</p></noscript>
</form>

<div class="servers-toolbar" data-intro>
<!--
  The summary is not a live region, since it changes with every keystroke
  in the search field. The announcer further down says what changed, once
  the reader has stopped typing.
-->
<p class="servers-summary" id="servers-summary">{{{ if !pending }}}{{tx("servers:text.summary", shown, total, players)}}{{{ end }}} <time id="servers-updated" datetime="{updated}"></time></p>
<button class="btn btn-outline btn-sm" id="servers-refresh" type="button" disabled><!-- IMPORT partials/icons/refresh.tpl --><span>{{tx("servers:refresh")}}</span></button>
</div>

<!--
  The table scrolls sideways on its own when the viewport is too narrow,
  so that the page never does. A keyboard user has to be able to scroll it
  too, hence the tabindex, and an element that takes focus needs a role
  and a name, which come from the caption.
-->
<div class="servers-region" id="servers-region" role="region" aria-labelledby="servers-caption" tabindex="0"{{{ if !listed }}} hidden{{{ end }}} data-intro>
<table class="servers-table" id="servers-table">
<caption class="visually-hidden" id="servers-caption">{{tx("servers:caption")}}</caption>
<thead>
<tr>
<th class="col-server" scope="col" data-sort="name"><button type="button"><span>{{tx("servers:column.server")}}</span><!-- IMPORT partials/icons/sort.tpl --></button></th>
<th class="col-players" scope="col" data-sort="players" aria-sort="descending"><button type="button"><span>{{tx("servers:column.players")}}</span><!-- IMPORT partials/icons/sort.tpl --></button></th>
<th class="col-map" scope="col" data-sort="map"><button type="button"><span>{{tx("servers:column.map")}}</span><!-- IMPORT partials/icons/sort.tpl --></button></th>
<th class="col-mode" scope="col" data-sort="mode"><button type="button"><span>{{tx("servers:column.mode")}}</span><!-- IMPORT partials/icons/sort.tpl --></button></th>
<th class="col-join" scope="col">{{tx("servers:column.join")}}</th>
</tr>
</thead>
<tbody id="servers-rows">
{{{ each servers }}}
<tr{{{ if ./hidden }}} hidden{{{ end }}}>
<th scope="row"><span class="cell-main" translate="no">{./name}</span><span class="cell-sub" translate="no">{./address}{{{ if ./mod }}} · {./mod}{{{ end }}}</span></th>
<td><span class="cell-main">{{tx("servers:text.players", ./players, ./max)}}</span>{{{ if ./bots }}}<span class="cell-sub">{{tx("servers:text.bots", ./bots)}}</span>{{{ end }}}</td>
<td><span class="cell-main" translate="no"{{{ if ./thumbnail }}} data-preview="{./thumbnail}"{{{ end }}}>{./map}</span></td>
<td>{{{ if ./mode_key }}}<span class="cell-main">{{tx(./mode_key)}}</span>{{{ else }}}<span class="cell-main">{{tx("servers:text.custom")}}</span><span class="cell-sub" translate="no">{./custom}</span>{{{ end }}}</td>
<td><a class="btn btn-accent btn-sm join" href="iw4x://{./address}">{{tx("servers:column.join")}}<span class="visually-hidden" translate="no"> {./name}</span></a></td>
</tr>
{{{ end }}}
</tbody>
</table>
</div>

<div class="notice notice-center" id="servers-empty"{{{ if !empty }}} hidden{{{ end }}}>
<p>{{tx("servers:empty")}}</p>
<button class="btn btn-outline btn-sm" id="servers-reset" type="button">{{tx("servers:reset")}}</button>
</div>

<!--
  While the list loads, an arc turns in its place (see _servers.scss). A
  screen reader skips it and reads the words next to it.
--><div class="notice notice-center servers-loading" id="servers-loading"{{{ if !pending }}} hidden{{{ end }}}>
<span class="spinner" aria-hidden="true"></span>
<p class="visually-hidden">{{tx("servers:text.loading")}}</p>
</div>
<div class="notice notice-center" id="servers-error"{{{ if !failed }}} hidden{{{ end }}}>
<p>{{tx("servers:error")}}</p>
<button class="btn btn-outline btn-sm" id="servers-retry" type="button">{{tx("servers:retry")}}</button>
</div>

<p class="visually-hidden" id="servers-announce" role="status"></p>

<!--
  The map thumbnail that shows while the pointer rests on a map name. It
  adds nothing that the name doesn't already say, which is why it is hidden
  from assistive technology and can't be brought up from the keyboard.
-->
<div class="servers-preview" id="servers-preview" aria-hidden="true">
<img id="servers-preview-image" alt="" width="320" height="182" decoding="async">
<p id="servers-preview-name" translate="no"></p>
</div>

<section class="servers-join" aria-labelledby="servers-join-heading" data-reveal>
<h2 id="servers-join-heading">{{tx("servers:join.heading")}}</h2>
<p>{{tx("servers:join.scheme")}}</p>
<p>{{tx("servers:join.console")}}</p>
</section>
</div>
</section>
