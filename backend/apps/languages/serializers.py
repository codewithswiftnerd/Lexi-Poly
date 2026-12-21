from rest_framework import serializers

from .models import Dialect, LanguageCluster


class DialectSerializer(serializers.ModelSerializer):
    cluster_name = serializers.CharField(source="cluster.name", read_only=True)
    cluster_slug = serializers.CharField(source="cluster.slug", read_only=True)
    letters = serializers.ListField(child=serializers.CharField(), read_only=True)
    entry_count = serializers.IntegerField(read_only=True)

    class Meta:
        model = Dialect
        fields = [
            "id", "name", "slug", "description", "region", "alphabet", "letters",
            "is_active", "is_public", "display_order", "cluster", "cluster_name", "cluster_slug",
            "entry_count", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}

    def validate_slug(self, value):
        return value.lower()


class ClusterSerializer(serializers.ModelSerializer):
    dialects = serializers.SerializerMethodField()

    class Meta:
        model = LanguageCluster
        fields = [
            "id", "name", "slug", "description", "region", "is_active", "display_order",
            "dialects", "created_at", "updated_at",
        ]
        read_only_fields = ["created_at", "updated_at"]
        extra_kwargs = {"slug": {"required": False}}

    def get_dialects(self, cluster):
        include_inactive = self.context.get("include_inactive", False)
        dialects = cluster.dialects.all()
        if not include_inactive:
            dialects = [d for d in dialects if d.is_active]
        return DialectSerializer(dialects, many=True, context=self.context).data
