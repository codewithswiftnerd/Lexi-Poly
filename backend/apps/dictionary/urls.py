from django.urls import path

from . import views_public as views

urlpatterns = [
    path("entries/", views.EntryListView.as_view()),
    path("entries/<slug:dialect>/<str:slug>/", views.EntryDetailView.as_view()),
    path("letters/", views.LetterIndexView.as_view()),
    path("suggest/", views.SuggestView.as_view()),
    path("search/", views.SearchView.as_view()),
    path("compare/", views.CompareView.as_view()),
    path("today/", views.WordOfTheDayView.as_view()),
    path("cards/", views.CardsView.as_view()),
    path("requests/", views.WordRequestCreateView.as_view()),
]
