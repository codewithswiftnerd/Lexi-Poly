from django.urls import path

from . import views_admin

urlpatterns = [
    path("roles/", views_admin.RoleListCreateView.as_view()),
    path("roles/<int:pk>/", views_admin.RoleDeleteView.as_view()),
]
