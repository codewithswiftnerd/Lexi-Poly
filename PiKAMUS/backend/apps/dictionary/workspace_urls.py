from django.urls import path

from . import views_workspace as views

urlpatterns = [
    path("entries/", views.WorkspaceEntryListCreateView.as_view()),
    path("entries/<int:pk>/", views.WorkspaceEntryDetailView.as_view()),
    path("entries/<int:pk>/images/", views.EntryImageUploadView.as_view()),
    path("entries/<int:pk>/audio/", views.EntryAudioUploadView.as_view()),
    path("images/<int:pk>/", views.ImageDetailView.as_view()),
    path("audio/<int:pk>/", views.AudioDetailView.as_view()),
    path("submit/", views.SubmitEntriesView.as_view()),
    path("submissions/", views.MySubmissionsView.as_view()),
    path("wanted/", views.WantedWordsView.as_view()),
    path("summary/", views.WorkspaceSummaryView.as_view()),
]
