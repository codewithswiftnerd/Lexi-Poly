"""Pluggable dictionary PDF templates.

Add a new template by subclassing DictionaryTemplate in a new module and
decorating it with @register. It then appears in /api/admin/exports/templates/
and the admin export screen automatically.
"""
from .base import DictionaryTemplate, get_template, list_templates, register  # noqa: F401
from . import classic  # noqa: F401,E402  (registers itself)
