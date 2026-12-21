"""Serve the built React app from Django.

Every GET to a path that is not an API, admin, static or media URL returns index.html, so
React Router can handle /login, /dictionary/jagoi/word and so on after a refresh or a shared link.
"""
from functools import lru_cache

from django.conf import settings
from django.http import Http404, HttpResponse, JsonResponse
from django.views.decorators.http import require_safe


@lru_cache(maxsize=1)
def _index_html():
    path = settings.FRONTEND_DIST / "index.html"
    try:
        return path.read_bytes()
    except FileNotFoundError:
        return None


@require_safe
def spa(request, path=""):
    # A request for a file (has an extension) that WhiteNoise did not find is a real 404,
    # not a page for React Router.
    if "." in path.rsplit("/", 1)[-1]:
        raise Http404
    html = _index_html()
    if html is None:
        return HttpResponse(
            "The frontend has not been built. Run `npm run build` in frontend/, or use the Vite dev server.",
            status=503,
            content_type="text/plain",
        )
    response = HttpResponse(html, content_type="text/html; charset=utf-8")
    response["Cache-Control"] = "no-cache"
    return response


def api_not_found(request, path=""):
    """Unknown /api/ URLs get a JSON 404, never the website's HTML."""
    return JsonResponse({"detail": "Not found."}, status=404)
