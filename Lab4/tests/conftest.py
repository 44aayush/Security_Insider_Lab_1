"""Shared pytest fixtures for the Lab 4 unit tests (stdlib only).

``fixtures/sample_ddos.csv`` is a byte-for-byte copy of ``../Lab3/tests/fixtures/sample_ddos.csv``
(3,187 rows, 34 inf rows), sha256
``e11e365a1de7456954074532a1bd9c6583d7046d666b7a4ae8c360fcdd01db3f``.
Unit tests never read the 77 MB CSV.
"""
from __future__ import annotations

from pathlib import Path

import pytest

FIXTURES = Path(__file__).resolve().parent / "fixtures"
LFS_POINTER_PREFIX = b"version https://git-lfs"


def is_real(path: Path) -> bool:
    """Tell whether a data file exists and is not a git-lfs pointer.

    Args:
        path: File to check.

    Returns:
        True if the file exists and its first bytes are not a git-lfs pointer header.
    """
    if not path.is_file():
        return False
    with path.open("rb") as handle:
        return not handle.read(len(LFS_POINTER_PREFIX)).startswith(LFS_POINTER_PREFIX)


@pytest.fixture(name="fixture_csv")
def _fixture_csv() -> Path:
    """Return the path of the small sample CSV.

    Returns:
        Path of tests/fixtures/sample_ddos.csv.
    """
    return FIXTURES / "sample_ddos.csv"


@pytest.fixture(name="always_malicious_path")
def _always_malicious_path() -> Path:
    """Return the path of the always-Malicious stub model.

    Returns:
        Path of tests/fixtures/always_malicious.json.
    """
    return FIXTURES / "always_malicious.json"
