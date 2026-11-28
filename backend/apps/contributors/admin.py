from django.contrib import admin

from .models import ContributorApplication, ContributorHelper


class HelperInline(admin.TabularInline):
    model = ContributorHelper
    extra = 0


@admin.register(ContributorApplication)
class ContributorApplicationAdmin(admin.ModelAdmin):
    list_display = ["full_name", "email", "dialect", "status", "created_at"]
    list_filter = ["status", "dialect"]
    search_fields = ["full_name", "email", "village"]
    inlines = [HelperInline]
