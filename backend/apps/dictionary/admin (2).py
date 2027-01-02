from django.contrib import admin

from .models import ArchiveEntry, LexicalAudio, LexicalEntry, LexicalImage, Submission, WordRequest


class ImageInline(admin.TabularInline):
    model = LexicalImage
    extra = 0


class AudioInline(admin.TabularInline):
    model = LexicalAudio
    extra = 0


@admin.register(LexicalEntry)
class LexicalEntryAdmin(admin.ModelAdmin):
    list_display = ["headword", "dialect", "status", "part_of_speech", "contributor", "updated_at"]
    list_filter = ["status", "dialect", "part_of_speech"]
    search_fields = ["headword", "definition_en", "definition_ms"]
    readonly_fields = ["slug", "created_at", "updated_at"]
    inlines = [ImageInline, AudioInline]


@admin.register(Submission)
class SubmissionAdmin(admin.ModelAdmin):
    list_display = ["id", "contributor", "entry_count", "status", "submitted_at"]
    list_filter = ["status"]


@admin.register(ArchiveEntry)
class ArchiveEntryAdmin(admin.ModelAdmin):
    list_display = ["entry", "reason", "previous_status", "archived_by", "created_at", "restored_at"]
    list_filter = ["reason"]


@admin.register(WordRequest)
class WordRequestAdmin(admin.ModelAdmin):
    list_display = ["text", "dialect", "count", "status", "last_requested_at"]
    list_filter = ["status", "dialect"]
    search_fields = ["text"]
