"""Shared test helpers."""
from __future__ import annotations

from pathlib import Path

LFS_POINTER_PREFIX = b"version https://git-lfs"


def is_real(path: Path) -> bool:
    """Return True if `path` exists and is real content, not a git-lfs pointer.

    Args:
        path: File to check.

    Returns:
        True when the file exists and does not start with the git-lfs pointer header.
    """
    path = Path(path)
    if not path.is_file():
        return False
    with path.open("rb") as fh:
        return not fh.read(len(LFS_POINTER_PREFIX)).startswith(LFS_POINTER_PREFIX)
