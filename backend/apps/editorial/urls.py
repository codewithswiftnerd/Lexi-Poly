from django.urls import path

from . import views

urlpatterns = [
    # Reviewers
    path("review/queue/", views.ReviewQueueView.as_view()),
    path("review/entries/<int:pk>/", views.ReviewEntryDetailView.as_view()),
    path("review/entries/<int:pk>/decision/", views.ReviewDecisionView.as_view()),
    # Editors and the Editor-in-Chief
    path("editor/summary/", views.EditorSummaryView.as_view()),
    path("editor/for-review/", views.ForReviewView.as_view()),
    path("editor/for-final/", views.ForFinalApprovalView.as_view()),
    path("editor/entries/<int:pk>/", views.EditorEntryView.as_view()),
    path("editor/entries/<int:pk>/decision/", views.EditorDecisionView.as_view()),
    path("editor/entries/<int:pk>/final/", views.ChiefFinalView.as_view()),
    path("editor/entries/<int:pk>/restore/", views.ChiefRestoreView.as_view()),
    path("editor/archive/", views.EditorArchiveView.as_view()),
    path("editor/applications/", views.EditorApplicationListView.as_view()),
    path("editor/applications/<int:pk>/decision/", views.EditorApplicationDecisionView.as_view()),
    path("editor/applications/<int:pk>/final/", views.ChiefApplicationFinalView.as_view()),
]
