from __future__ import annotations

import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
BACKEND_ROOT = REPO_ROOT / "backend"
if str(BACKEND_ROOT) not in sys.path:
    # The snapshot loader (app.data.model_store) is stdlib-only and safe to import here.
    sys.path.insert(0, str(BACKEND_ROOT))
