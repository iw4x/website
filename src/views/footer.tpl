<!--
  The page data, which ajaxify takes as the data of the first page instead
  of fetching it (see public/src/ajaxify.js). It is in #content, the same
  as in NodeBB, so that it goes away with the first page.
-->
<script type="application/json" id="ajaxify-data">{{_ajaxify_json}}</script>
</main>
<footer class="site-footer">
<nav aria-labelledby="footer-label">
<span class="visually-hidden" id="footer-label">{{tx("global:footer.label")}}</span>
<ul>
<li><a href="https://discord.com/invite/pV2qJscTXf">{{tx("global:footer.discord")}}</a></li>
<li><a href="https://github.com/iw4x">{{tx("global:footer.github")}}</a></li>
<li><a href="https://forum.iw4x.io/">{{tx("global:forum.visit")}}</a></li>
<li><a href="/#download">{{tx("global:footer.download")}}</a></li>
</ul>
</nav>
<p class="site-footer-disclaimer">{{tx("global:footer.disclaimer")}}</p>
<!--
  The pride flag, as on the old site: the rainbow, then the stripes that
  the Progress and intersex flags add, one span each (see _shell.scss).
-->
<div class="pride" aria-hidden="true"><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span></div>
</footer>
</body>
</html>
