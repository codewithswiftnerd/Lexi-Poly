from django.urls import path

from . import views

urlpatterns = [
    path("users/", views.AdminUserListView.as_view()),
    path("users/<int:pk>/", views.AdminUserDetailView.as_view()),
]
