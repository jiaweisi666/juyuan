"""Packaged universal-web-api sidecar used by the Juyuan desktop app."""

from __future__ import annotations

import os
import shutil
import sys
from pathlib import Path


def _bundle_root() -> Path:
    if getattr(sys, "frozen", False):
        return Path(getattr(sys, "_MEIPASS"))
    return Path(__file__).resolve().parents[1] / "vendor" / "universal-web-api"


def _copy_defaults(source: Path, target: Path) -> None:
    if not source.exists():
        return
    target.mkdir(parents=True, exist_ok=True)
    for item in source.iterdir():
        destination = target / item.name
        if item.is_dir():
            _copy_defaults(item, destination)
        elif not destination.exists():
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, destination)


def _configure_streams(log_dir: Path) -> None:
    log_dir.mkdir(parents=True, exist_ok=True)
    stream = open(log_dir / "universal-web-api.stdout.log", "a", encoding="utf-8", buffering=1)
    sys.stdout = stream
    sys.stderr = stream


def main() -> int:
    root = Path(
        os.getenv("JUYUAN_DATA_DIR", Path(os.getenv("LOCALAPPDATA", ".")) / "Juyuan")
    )
    workdir = Path(
        os.getenv("JUYUAN_UNIVERSAL_WORKDIR", root / "runtime" / "universal-web-api")
    )
    log_dir = Path(os.getenv("LOG_DIR", root / "logs"))
    _configure_streams(log_dir)

    bundle = _bundle_root()
    _copy_defaults(bundle / "config", workdir / "config")
    _copy_defaults(bundle / "static", workdir / "static")
    workdir.mkdir(parents=True, exist_ok=True)
    os.chdir(workdir)

    config_dir = workdir / "config"
    os.environ.setdefault("SITES_CONFIG_FILE", str(config_dir / "sites.json"))
    os.environ.setdefault("SITES_LOCAL_FILE", str(config_dir / "sites.local.json"))
    os.environ.setdefault("COMMANDS_CONFIG_FILE", str(config_dir / "commands.json"))
    os.environ.setdefault("COMMANDS_LOCAL_FILE", str(config_dir / "commands.local.json"))
    os.environ.setdefault("PARSERS_CONFIG_FILE", str(config_dir / "parsers.json"))
    os.environ["AUTO_UPDATE_ENABLED"] = "false"
    os.environ["AUTO_OPEN_BROWSER"] = "false"
    os.environ["UWAPI_DOTENV_OVERRIDE"] = "0"

    if not getattr(sys, "frozen", False):
        sys.path.insert(0, str(bundle))

    import uvicorn
    from fastapi import Request
    from fastapi.responses import JSONResponse

    import main as universal_main

    control_token = os.environ.get("JUYUAN_CONTROL_TOKEN", "")
    config = uvicorn.Config(
        universal_main.app,
        host=os.getenv("APP_HOST", "127.0.0.1"),
        port=int(os.getenv("APP_PORT", "8199")),
        reload=False,
        access_log=False,
        log_config=None,
    )
    server = uvicorn.Server(config)

    @universal_main.app.post("/__desktop/shutdown")
    async def desktop_shutdown(request: Request):
        if not control_token or request.headers.get("x-juyuan-control") != control_token:
            return JSONResponse({"error": "forbidden"}, status_code=403)
        server.should_exit = True
        return {"status": "stopping"}

    server.run()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
