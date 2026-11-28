from django.urls import path

from . import views

urlpatterns = [
    path("clusters/", views.PublicClusterListView.as_view()),
    path("dialects/", views.PublicDialectListView.as_view()),
    path("dialects/<slug:slug>/", views.PublicDialectDetailView.as_view()),
]
