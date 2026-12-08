"""Build the BPF object and check its BTF layout and sections (host, no root)."""
import re
import shutil
import subprocess
from pathlib import Path

import pytest

SRC_DIR = Path(__file__).resolve().parents[1] / "xdp"
SOURCES = ("lab4_common.h", "lab4_xdp.bpf.c", "Makefile")
TOOLS = ("clang", "bpftool", "llvm-objdump", "make")
EXPECTED_SIZES = {"tree_node": 24, "ids_config": 24, "flow_key": 16, "test_vec": 80,
                  "test_result": 16}

pytestmark = pytest.mark.skipif(
    any(shutil.which(t) is None for t in TOOLS), reason="clang/bpftool/llvm-objdump/make missing")


def run(*cmd: str) -> subprocess.CompletedProcess:
    """Runs a command, capturing merged output."""
    return subprocess.run(cmd, capture_output=True, text=True, check=False)


@pytest.fixture(scope="module", name="xdp_dir")
def xdp_dir_fixture(tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Copies the BPF sources into a temp dir, so the repo's own object is never touched."""
    build = tmp_path_factory.mktemp("xdp_build")
    for name in SOURCES:
        shutil.copy(SRC_DIR / name, build / name)
    return build


@pytest.fixture(scope="module", name="built")
def built_fixture(xdp_dir: Path) -> subprocess.CompletedProcess:
    """Builds the object from scratch in the temp dir."""
    return run("make", "-C", str(xdp_dir))


def test_make_clean_build(built: subprocess.CompletedProcess, xdp_dir: Path) -> None:
    """make exits 0 and prints no warning."""
    assert built.returncode == 0, built.stderr
    assert "warning" not in (built.stdout + built.stderr).lower()
    assert (xdp_dir / "lab4_xdp.bpf.o").exists()


def test_struct_sizes(built: subprocess.CompletedProcess, xdp_dir: Path) -> None:
    """BTF sizes of the shared structs equal the contract."""
    assert built.returncode == 0
    out = run("bpftool", "btf", "dump", "file", str(xdp_dir / "lab4_xdp.bpf.o")).stdout
    for name, size in EXPECTED_SIZES.items():
        match = re.search(rf"STRUCT '{name}' size=(\d+)", out)
        assert match and int(match.group(1)) == size, name


def test_xdp_sections(built: subprocess.CompletedProcess, xdp_dir: Path) -> None:
    """The object has an xdp section (both programs use SEC("xdp"))."""
    assert built.returncode == 0
    obj = str(xdp_dir / "lab4_xdp.bpf.o")
    assert re.search(r"\bxdp\b", run("llvm-objdump", "-h", obj).stdout)
    syms = run("llvm-objdump", "-t", obj).stdout
    assert "xdp_ids" in syms and "classify_test" in syms
