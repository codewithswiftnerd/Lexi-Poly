from django.urls import path

from . import views

urlpatterns = [
    path("applications/", views.MyApplicationsView.as_view()),
    path("my-dialects/", views.MyContributionDialectsView.as_view()),
]
