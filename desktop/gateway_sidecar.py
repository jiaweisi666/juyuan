"""Juyuan FastAPI gateway packaged as a Tauri Sidecar."""

from __future__ import annotations

import os
import sys
from pathlib import Path


def _configure_streams() -> None:
    root = Path(os.getenv("JUYUAN_DATA_DIR", Path(os.getenv("LOCALAPPDATA", ".")) / "Juyuan"))
    log_dir = Path(os.getenv("LOG_DIR", root / "logs"))
    log_dir.mkdir(parents=True, exist_ok=True)
    stream = open(log_dir / "juyuan-gateway.stdout.log", "a", encoding="utf-8", buffering=1)
    sys.stdout = stream
    sys.stderr = stream


def main() -> int:
    _configure_streams()
    settings_root = os.getenv("JUYUAN_DATA_DIR")
    if settings_root:
        os.environ.setdefault("GATEWAY_DATA_DIR", str(Path(settings_root) / "data"))
    os.environ["GATEWAY_DEBUG"] = "false"
    os.environ.setdefault("GATEWAY_HOST", "127.0.0.1")

    if not getattr(sys, "frozen", False):
        repo_root = Path(__file__).resolve().parents[1]
        sys.path.insert(0, str(repo_root / "backend"))

    import uvicorn
    from fastapi import Request
    from fastapi.responses import JSONResponse

    from app.main import app

    control_token = os.environ.get("JUYUAN_CONTROL_TOKEN", "")
    config = uvicorn.Config(
        app,
        host=os.getenv("GATEWAY_HOST", "127.0.0.1"),
        port=int(os.getenv("GATEWAY_PORT", "8300")),
        reload=False,
        access_log=False,
        log_config=None,
    )
    server = uvicorn.Server(config)

    @app.post("/__desktop/shutdown")
    async def desktop_shutdown(request: Request):
        if not control_token or request.headers.get("x-juyuan-control") != control_token:
            return JSONResponse({"error": "forbidden"}, status_code=403)
        server.should_exit = True
        return {"status": "stopping"}

    server.run()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
