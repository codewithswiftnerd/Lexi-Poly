from django.urls import path

from . import views

urlpatterns = [
    path("templates/", views.TemplateListView.as_view()),
    path("pdf/", views.PdfExportView.as_view()),
    path("docx/", views.DocxExportView.as_view()),
    path("data/", views.DataExportView.as_view()),
]
