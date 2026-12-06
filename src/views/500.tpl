<section class="message">
<h1 class="heading">{{tx("global:error.heading")}}</h1>
{{{ if client }}}
<p class="lead">{{tx("global:error.client")}}</p>
{{{ else }}}
<p class="lead">{{tx("global:error.server")}}</p>
{{{ end }}}
<div class="message-actions">
<a class="btn btn-accent btn-sm" href="/">{{tx("global:404.home")}}</a>
</div>
</section>
