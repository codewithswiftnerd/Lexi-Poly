from dataclasses import dataclass, field
from typing import Callable, List, Optional

_REGISTRY = {}


@dataclass
class ExportEntry:
    """Plain data handed to templates, so templates never touch the ORM."""

    headword: str
    ipa: str = ""
    part_of_speech: str = ""
    definition_ms: str = ""
    definition_en: str = ""
    example_sentence: str = ""
    example_ms: str = ""
    example_en: str = ""
    contributor: str = ""
    # Each loader returns raw image bytes (or None); called lazily while rendering.
    image_loaders: List[Callable[[], Optional[bytes]]] = field(default_factory=list)


@dataclass
class ExportDialect:
    name: str
    cluster: str = ""
    region: str = ""
    description: str = ""
    alphabet: str = "ABCDEFGHIJKLMNOPQRSTUVWXYZ"


class DictionaryTemplate:
    key = ""
    name = ""
    description = ""

    def render(self, dialect: ExportDialect, entries: List[ExportEntry], options: dict) -> bytes:
        raise NotImplementedError


def register(cls):
    if not cls.key:
        raise ValueError("Template needs a key")
    _REGISTRY[cls.key] = cls
    return cls


def get_template(key):
    cls = _REGISTRY.get(key)
    return cls() if cls else None


def list_templates():
    return [{"key": c.key, "name": c.name, "description": c.description} for c in _REGISTRY.values()]
