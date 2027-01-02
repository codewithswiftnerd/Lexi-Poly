from django.contrib.auth import authenticate, password_validation
from rest_framework import serializers

from .models import User, UserProfile


class ProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = ["role", "phone_number", "village", "district", "state", "bio", "created_at", "updated_at"]
        read_only_fields = ["role", "created_at", "updated_at"]


class UserSerializer(serializers.ModelSerializer):
    profile = ProfileSerializer(read_only=True)
    full_name = serializers.CharField(read_only=True)
    is_admin = serializers.BooleanField(source="is_platform_admin", read_only=True)
    is_owner = serializers.BooleanField(source="is_superuser", read_only=True)  # may choose administrators
    is_contributor = serializers.BooleanField(source="is_approved_contributor", read_only=True)
    contributor_application_status = serializers.SerializerMethodField()
    editorial_roles = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "first_name", "last_name", "full_name", "date_joined",
            "is_admin", "is_owner", "is_contributor", "contributor_application_status", "editorial_roles", "profile",
        ]
        read_only_fields = ["id", "email", "date_joined"]

    def get_editorial_roles(self, user):
        return [
            {"role": r.role, "dialect": r.dialect.slug, "dialect_name": r.dialect.name}
            for r in user.editorial_roles.all()
        ]

    def get_contributor_application_status(self, user):
        app = user.contributor_applications.order_by("-created_at").first()
        return app.status if app else None


class RegisterSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, trim_whitespace=True)
    last_name = serializers.CharField(max_length=150, trim_whitespace=True)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, min_length=8, max_length=128, trim_whitespace=False)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("An account with this email already exists.")
        return value

    def validate(self, attrs):
        candidate = User(email=attrs["email"], first_name=attrs["first_name"], last_name=attrs["last_name"])
        password_validation.validate_password(attrs["password"], user=candidate)
        return attrs

    def create(self, validated):
        return User.objects.create_user(
            email=validated["email"],
            password=validated["password"],
            first_name=validated["first_name"],
            last_name=validated["last_name"],
        )


class LoginSerializer(serializers.Serializer):
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate(self, attrs):
        user = authenticate(
            request=self.context.get("request"),
            username=attrs["email"].strip().lower(),
            password=attrs["password"],
        )
        if not user:
            raise serializers.ValidationError("Incorrect email or password.")
        if not user.is_active:
            raise serializers.ValidationError("This account has been deactivated.")
        attrs["user"] = user
        return attrs


class UpdateMeSerializer(serializers.Serializer):
    first_name = serializers.CharField(max_length=150, required=False)
    last_name = serializers.CharField(max_length=150, required=False)
    phone_number = serializers.CharField(max_length=32, required=False, allow_blank=True)
    village = serializers.CharField(max_length=120, required=False, allow_blank=True)
    district = serializers.CharField(max_length=120, required=False, allow_blank=True)
    state = serializers.CharField(max_length=120, required=False, allow_blank=True)
    bio = serializers.CharField(max_length=2000, required=False, allow_blank=True)

    def update(self, user, validated):
        for field in ("first_name", "last_name"):
            if field in validated:
                setattr(user, field, validated[field])
        user.save()
        profile = user.profile
        for field in ("phone_number", "village", "district", "state", "bio"):
            if field in validated:
                setattr(profile, field, validated[field])
        profile.save()
        return user


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(trim_whitespace=False)
    new_password = serializers.CharField(min_length=8, max_length=128, trim_whitespace=False)

    def validate(self, attrs):
        user = self.context["request"].user
        if not user.check_password(attrs["current_password"]):
            raise serializers.ValidationError({"current_password": ["Current password is incorrect."]})
        password_validation.validate_password(attrs["new_password"], user=user)
        return attrs


class AdminUserSerializer(UserSerializer):
    is_active = serializers.BooleanField(read_only=True)
    last_login = serializers.DateTimeField(read_only=True)

    class Meta(UserSerializer.Meta):
        fields = UserSerializer.Meta.fields + ["is_active", "last_login"]
