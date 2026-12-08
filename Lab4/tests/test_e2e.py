"""End-to-end check on the full CSV; run with -m e2e."""
from __future__ import annotations

import pytest

import common
import preprocess as pp
from conftest import is_real

pytestmark = pytest.mark.e2e
if not is_real(common.DEFAULT_CSV):
    pytest.skip("Friday CSV missing or a git-lfs pointer (run: git lfs pull)",
                allow_module_level=True)


def test_full_csv_counts() -> None:
    """Raw, clean and split counts per class match the verified numbers after the kernel-feature dedup."""
    splits, s = pp.preprocess(common.DEFAULT_CSV)
    assert s["raw_shape"][0] == 225_745 and s["raw_shape"][1] == 79
    assert s["raw_class_counts"] == {"DDoS": 128_027, "BENIGN": 97_718}
    assert s["clean_shape"][0] == 223_082
    assert s["clean_class_counts"] == {"DDoS": 128_014, "BENIGN": 95_068}
    assert s["kernel_duplicate_rows"] == {"n": 70_964, "by_class": {"BENIGN": 54_034, "DDoS": 16_930}}
    assert s["kernel_conflicting_vectors"] == 18
    assert s["kernel_shape"] == [152_118, common.N_FEATURES]
    assert s["kernel_class_counts"] == {"DDoS": 111_084, "BENIGN": 41_034}
    assert s["split_sizes"] == {"train": 106_482, "val": 22_818, "test": 22_818}
    assert splits.x_test.shape == (22_818, common.N_FEATURES)
    assert splits.feature_names == [n for n, _ in common.KERNEL_FEATURES]


def test_full_csv_split_class_counts() -> None:
    """Per-split class counts match the verified numbers after the kernel-feature dedup."""
    _, s = pp.preprocess(common.DEFAULT_CSV)
    counts = s["split_class_counts"]
    assert counts["train"] == {"DDoS": 77_758, "BENIGN": 28_724}
    assert counts["val"] == {"DDoS": 16_663, "BENIGN": 6_155}
    assert counts["test"] == {"DDoS": 16_663, "BENIGN": 6_155}
