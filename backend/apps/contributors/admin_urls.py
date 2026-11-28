from django.urls import path

from . import views

urlpatterns = [
    path("applications/", views.AdminApplicationListView.as_view()),
    path("applications/<int:pk>/", views.AdminApplicationDetailView.as_view()),
    path("applications/<int:pk>/decision/", views.AdminApplicationDecisionView.as_view()),
]
