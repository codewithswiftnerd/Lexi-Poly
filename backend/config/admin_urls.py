"""All administrator-only API routes live under /api/admin/."""
from django.urls import include, path

urlpatterns = [
    path("", include("apps.accounts.admin_urls")),
    path("", include("apps.languages.admin_urls")),
    path("", include("apps.contributors.admin_urls")),
    path("", include("apps.dictionary.admin_urls")),
    path("", include("apps.editorial.admin_urls")),
    path("exports/", include("apps.exports.urls")),
]
