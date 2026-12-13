from __future__ import annotations

import ast
from pathlib import Path

APP_ROOT = Path(__file__).resolve().parents[1] / "app"
ML_PACKAGES = {
    "numpy",
    "pandas",
    "openpyxl",
    "scikit_learn",
    "sklearn",
    "statsmodels",
    "threadpoolctl",
}


def imported_roots(path: Path) -> set[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    roots: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            roots.update(alias.name.split(".")[0] for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.module:
            roots.add(node.module.split(".")[0])
    return roots


def test_api_runtime_imports_no_ml_packages() -> None:
    offenders = {
        str(path.relative_to(APP_ROOT)): sorted(imported_roots(path) & ML_PACKAGES)
        for path in APP_ROOT.rglob("*.py")
        if imported_roots(path) & ML_PACKAGES
    }
    assert not offenders, offenders
