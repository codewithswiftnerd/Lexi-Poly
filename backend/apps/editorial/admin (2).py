from django.contrib import admin

from .models import ApplicationReview, EditorialRole, EntryReview, EntryRevision


@admin.register(EditorialRole)
class EditorialRoleAdmin(admin.ModelAdmin):
    list_display = ["user", "role", "dialect", "created_at"]
    list_filter = ["role", "dialect"]
    search_fields = ["user__email", "user__first_name", "user__last_name"]


@admin.register(EntryReview)
class EntryReviewAdmin(admin.ModelAdmin):
    list_display = ["entry", "user", "stage", "decision", "is_current", "created_at"]
    list_filter = ["stage", "decision", "is_current"]


admin.site.register(EntryRevision)
admin.site.register(ApplicationReview)
