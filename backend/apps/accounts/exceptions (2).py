import logging

from django.core.exceptions import ValidationError as DjangoValidationError
from django.http import Http404
from rest_framework import status
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler

logger = logging.getLogger(__name__)


def api_exception_handler(exc, context):
    """Return consistent JSON errors: {"detail": str, "errors": {...}}."""
    if isinstance(exc, DjangoValidationError):
        exc = ValidationError(exc.message_dict if hasattr(exc, "message_dict") else exc.messages)

    response = exception_handler(exc, context)
    if response is None:
        if isinstance(exc, Http404):
            return Response({"detail": "Not found."}, status=status.HTTP_404_NOT_FOUND)
        logger.exception("Unhandled API error", exc_info=exc)
        return Response(
            {"detail": "Something went wrong on the server. Please try again."},
            status=status.HTTP_500_INTERNAL_SERVER_ERROR,
        )

    data = response.data
    if isinstance(exc, ValidationError):
        if isinstance(data, dict):
            first = next(iter(data.values()), None)
            message = first[0] if isinstance(first, list) and first else str(first or "Invalid input.")
            if isinstance(data.get("non_field_errors"), list) and data["non_field_errors"]:
                message = data["non_field_errors"][0]
            response.data = {"detail": str(message), "errors": data}
        else:
            response.data = {"detail": str(data[0]) if data else "Invalid input.", "errors": {"non_field_errors": data}}
    return response
