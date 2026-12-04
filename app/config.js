/* Study Loop Kit — where this copy of the kit lives online. The one place that holds these two addresses:
 * `python3 slk.py` reads the same values from this file (tools/slk_registry.py read_config), so set them here only.
 *
 *   repo   "owner/name" of the GitHub repository that collects shared lessons, e.g. "my-org/study-loop-kit".
 *          With it, "Offer this lesson" and "Report a mistake" open a pre-filled GitHub issue form; without it
 *          (""), they copy a short text and explain where to send it.
 *   pages  the published site, e.g. "https://my-org.github.io/study-loop-kit/" ("" = not published). The app
 *          names it when it runs from a file and a family lesson needs the web address.
 *          The voice key and the child's progress are kept per address: on "https://<owner>.github.io/<repo>/" every
 *          other Pages project of that owner shares it and could read them. Prefer a custom domain, or a
 *          user/organisation site that holds nothing else (README "Publishing your copy").
 *
 * After changing them, run `python3 slk.py registry build` (the gallery's links use them).
 *
 *   filmHost  the films' host for this copy of the kit (film/avatars/<name>/, contract §8.18): "auto" (the kit's own
 *          host, the finch, and none in maths), "none", or an avatar's name. A film's own "host" and the parent's
 *          choice in the app (Settings) come first. `python3 slk.py` reads it too (tools/slk_avatars.py kit_default).
 */
(function (root) {
  "use strict";
  var SLK = root.SLK = root.SLK || {};
  SLK.config = { repo: "studyloopkit/study-loop-kit", pages: "https://studyloopkit.org/", filmHost: "auto" };
})(typeof globalThis !== "undefined" ? globalThis : this);
