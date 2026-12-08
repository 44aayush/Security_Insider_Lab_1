"""Tests for the engineering fixes: stale-output cleanup, zoom text, input guards, loss check."""
from __future__ import annotations

from pathlib import Path

import pytest
import torch
from torch import nn

import common
import figure_index
import main
import preprocess
import roc_curves
from dl import dl_common

KEPT_FILES = ["figures/my_own_plot.png", "metrics/metrics.json", "run.log", "notes.txt"]
NAN_EPOCH = 1


def _touch(path: Path) -> None:
    """Create an empty file, with parent directories.

    Args:
        path: File to create.
    """
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text("x", encoding="utf-8")


def test_stale_outputs_removed_and_others_kept(tmp_path: Path) -> None:
    """Catalog figures, the index and comparison tables go; unrelated files stay."""
    stale = ["figures/roc_test_zoom.png", "figures/roc_test_zoom.pdf", "figures/confusion_cnn.png",
             "figures/INDEX.md", "metrics/comparison_test.csv", "metrics/comparison_val.tex"]
    for name in stale + KEPT_FILES:
        _touch(tmp_path / name)
    removed = main.remove_stale_outputs(tmp_path)
    assert sorted(p.relative_to(tmp_path).as_posix() for p in removed) == sorted(stale)
    for name in stale:
        assert not (tmp_path / name).exists(), name
    for name in KEPT_FILES:
        assert (tmp_path / name).exists(), name


def test_stale_cleanup_on_missing_folder(tmp_path: Path) -> None:
    """A fresh output root has nothing to remove."""
    assert main.remove_stale_outputs(tmp_path / "nothing") == []


def test_zoom_text_matches_constants() -> None:
    """The catalog text for the zoomed ROC is built from the plot's zoom limits."""
    chart = figure_index.FIGURE_CATALOG["roc_test_zoom"][1]
    assert f"FPR 0-{roc_curves.ZOOM_FPR_MAX:g}" in chart
    assert f"TPR {roc_curves.ZOOM_TPR_MIN:g}-1" in chart


def test_load_raw_rejects_lfs_pointer(tmp_path: Path) -> None:
    """A git-lfs pointer file raises a ValueError that says how to fix it."""
    path = tmp_path / "ptr.csv"
    path.write_text("version https://git-lfs.github.com/spec/v1\noid sha256:0\nsize 1\n",
                    encoding="utf-8")
    with pytest.raises(ValueError, match="git lfs pull"):
        preprocess.load_raw(path)


def test_load_raw_rejects_missing_label(tmp_path: Path) -> None:
    """A CSV without a Label column raises a ValueError naming the file."""
    path = tmp_path / "nolabel.csv"
    path.write_text(" a , b \n1,2\n", encoding="utf-8")
    with pytest.raises(ValueError, match="nolabel.csv"):
        preprocess.load_raw(path)


class _NanNet(nn.Module):
    """Tiny network whose logits are always NaN."""

    def __init__(self, n_features: int) -> None:
        """Create one linear layer.

        Args:
            n_features: Number of input features.
        """
        super().__init__()
        self.lin = nn.Linear(n_features, 1)

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        """Return NaN logits of shape (batch, 1).

        Args:
            x: Input batch.

        Returns:
            NaN tensor that still depends on the parameters.
        """
        return self.lin(x) * float("nan")


def test_train_model_raises_on_non_finite_loss(splits: common.DataSplits) -> None:
    """A NaN loss stops training with a RuntimeError naming the model and the epoch."""
    model = _NanNet(splits.x_train.shape[1])
    with pytest.raises(RuntimeError, match=rf"_NanNet.*epoch {NAN_EPOCH}"):
        dl_common.train_model(model, splits, max_epochs=2)
