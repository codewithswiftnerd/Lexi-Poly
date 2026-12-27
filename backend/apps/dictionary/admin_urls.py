from django.urls import path

from . import views_admin as views

urlpatterns = [
    path("stats/", views.AdminStatsView.as_view()),
    path("overview/", views.AdminOverviewView.as_view()),
    path("requests/", views.AdminWordRequestListView.as_view()),
    path("requests/<int:pk>/", views.AdminWordRequestDetailView.as_view()),
    path("entries/", views.AdminEntryListCreateView.as_view()),
    path("entries/bulk/", views.AdminBulkActionView.as_view()),
    path("entries/<int:pk>/", views.AdminEntryDetailView.as_view()),
    path("entries/<int:pk>/neighbours/", views.AdminEntryNeighboursView.as_view()),
    path("entries/<int:pk>/images/", views.AdminEntryImageUploadView.as_view()),
    path("entries/<int:pk>/audio/", views.AdminEntryAudioUploadView.as_view()),
    path("entries/<int:pk>/<str:action>/", views.AdminEntryActionView.as_view()),
    path("images/<int:pk>/", views.AdminImageDetailView.as_view()),
    path("audio/<int:pk>/", views.AdminAudioDetailView.as_view()),
    path("submissions/", views.AdminSubmissionListView.as_view()),
    path("submissions/<int:pk>/", views.AdminSubmissionDetailView.as_view()),
    path("archive/", views.AdminArchiveListView.as_view()),
]
