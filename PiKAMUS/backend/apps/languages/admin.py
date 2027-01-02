from django.contrib import admin

from .models import Dialect, LanguageCluster


class DialectInline(admin.TabularInline):
    model = Dialect
    extra = 0
    prepopulated_fields = {"slug": ("name",)}


@admin.register(LanguageCluster)
class LanguageClusterAdmin(admin.ModelAdmin):
    list_display = ["name", "region", "is_active", "display_order"]
    prepopulated_fields = {"slug": ("name",)}
    inlines = [DialectInline]


@admin.register(Dialect)
class DialectAdmin(admin.ModelAdmin):
    list_display = ["name", "cluster", "slug", "is_active", "is_public", "display_order"]
    list_filter = ["cluster", "is_active", "is_public"]
    prepopulated_fields = {"slug": ("name",)}
