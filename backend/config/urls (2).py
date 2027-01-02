from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path, re_path

from . import spa


def health(_request):
    return JsonResponse({"status": "ok"})


urlpatterns = [
    path("django-admin/", admin.site.urls),
    path("api/health/", health),
    path("api/auth/", include("apps.accounts.urls")),
    path("api/languages/", include("apps.languages.urls")),
    path("api/dictionary/", include("apps.dictionary.urls")),
    path("api/contributors/", include("apps.contributors.urls")),
    path("api/workspace/", include("apps.dictionary.workspace_urls")),
    path("api/editorial/", include("apps.editorial.urls")),
    path("api/admin/", include("config.admin_urls")),
    re_path(r"^api/(?P<path>.*)$", spa.api_not_found),
]

if settings.DEBUG and not settings.USE_CLOUDINARY:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)

# Everything else is the React app. This must stay last.
urlpatterns += [
    re_path(r"^(?!(?:api|django-admin|static|media|assets)(?:/|$))(?P<path>.*)$", spa.spa),
]
