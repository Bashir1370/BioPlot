#!/usr/bin/env python3
"""Upload ONLY the Vite dist/ output to a restricted DirectAdmin FTPS account.

Safety guarantees:
- Explicit FTPS with certificate validation; no unencrypted FTP fallback.
- Never deletes any remote file (not even stale assets).
- Does not upload source code, API PHP gateway, or .htaccess.
- Publishes entry pages after assets; replaces HTML and deployment state atomically.
- Skips unchanged files using a destination-specific SHA-256 ledger.
- Invalidates planned writes before transfer, so interrupted runs can safely retry.
- Attempts atomic HTML updates using a temporary file + FTP rename.
- Retries transient control/data-channel failures on a fresh FTPS connection.
"""

from __future__ import annotations

import argparse
import ftplib
import hashlib
import io
import json
import re
import os
from pathlib import Path
import ssl
import sys
import time

DIST = Path("dist").resolve()
FORBIDDEN_NAMES = {".htaccess", ".env", ".env.production", ".env.local"}
FORBIDDEN_DIRS = {"api", "cgi-bin", ".github", "node_modules"}
LAST_FILES = ("templates.html", "index.html", "blog/articles.json", "sitemap.xml", "robots.txt")
STATE_NAME = "bioplot-deploy-state.json"
STATE_LIMIT = 4 * 1024 * 1024
FTP_TIMEOUT_SECONDS = 120
MAX_UPLOAD_ATTEMPTS = 3
RETRY_DELAYS_SECONDS = (2, 5)


def require_env(name: str) -> str:
    value = os.getenv(name, "").strip()
    if not value:
        raise ValueError(f"Required GitHub environment secret is missing: {name}")
    return value


def remote_cd(ftp: ftplib.FTP_TLS, path: str, create: bool = False) -> None:
    # Accounts should be confined to a single public_html directory by DirectAdmin.
    ftp.cwd("/")
    for segment in path.replace("\\", "/").split("/"):
        if segment in {"", "."}:
            continue
        if segment == "..":
            raise ValueError("Parent segments are not allowed in FTP_REMOTE_DIR")
        try:
            ftp.cwd(segment)
        except ftplib.error_perm:
            if not create:
                raise
            ftp.mkd(segment)
            ftp.cwd(segment)


def connect_ftp(host: str, port: int, user: str, password: str,
                context: ssl.SSLContext) -> ftplib.FTP_TLS:
    ftp = ftplib.FTP_TLS(context=context, timeout=FTP_TIMEOUT_SECONDS)
    try:
        ftp.connect(host=host, port=port, timeout=FTP_TIMEOUT_SECONDS)
        ftp.login(user=user, passwd=password)
        ftp.prot_p()
        ftp.set_pasv(True)
        return ftp
    except Exception:
        ftp.close()
        raise


def close_ftp(ftp: ftplib.FTP_TLS | None) -> None:
    if ftp is None:
        return
    try:
        ftp.close()
    except OSError:
        pass


def eligible_path(relative: str, scope: str) -> bool:
    parts = relative.split("/")
    if not relative or any(p in {"", ".", ".."} or p in FORBIDDEN_DIRS or p.startswith(".") for p in parts):
        return False
    if parts[-1] in FORBIDDEN_NAMES or relative == STATE_NAME:
        return False
    if scope == "blog":
        return relative in {"blog/articles.json", "sitemap.xml", "robots.txt"} or bool(
            re.fullmatch(r"blog/(fa|en)/(?:[a-z0-9]+(?:-[a-z0-9]+)*/)?index\.html", relative)
        )
    return scope == "full"


def hash_file(path: Path) -> str:
    with path.open("rb") as source:
        return hashlib.file_digest(source, "sha256").hexdigest()


def release_files(root: Path, scope: str) -> dict[str, Path]:
    if scope == "full":
        if not (root / "index.html").is_file() or not (root / "assets").is_dir():
            raise FileNotFoundError("Full deployment requires Vite index.html and assets")
    else:
        for name in ("blog/fa/index.html", "blog/en/index.html", "sitemap.xml"):
            if not (root / name).is_file():
                raise FileNotFoundError("Blog package is missing " + name)
    files = {}
    for file in sorted(root.rglob("*")):
        if not file.is_file() or file.is_symlink() or any(p.is_symlink() for p in file.parents if p != root and root in p.parents):
            continue
        relative = file.relative_to(root).as_posix()
        if eligible_path(relative, scope):
            files[relative] = file
    if len(files) < 3:
        raise RuntimeError("Suspiciously small build: refusing to deploy")
    return files


def read_remote(ftp, name: str, limit: int) -> bytes:
    output = io.BytesIO()
    def collect(chunk):
        if output.tell() + len(chunk) > limit:
            raise ValueError("Remote file exceeds size limit: " + name)
        output.write(chunk)
    ftp.retrbinary("RETR " + name, collect)
    return output.getvalue()


def load_state(ftp) -> dict[str, str]:
    try:
        raw = read_remote(ftp, STATE_NAME, STATE_LIMIT)
    except ftplib.error_perm as exc:
        if str(exc).startswith("550"):
            print("No readable deployment ledger; initial upload will send all eligible files.")
            return {}
        raise
    try:
        obj = json.loads(raw)
        if obj.get("version") != 1 or not isinstance(obj.get("files"), dict):
            raise ValueError("Unexpected ledger schema")
        return {k: v for k, v in obj["files"].items()
                if isinstance(k, str) and eligible_path(k, "full")
                and isinstance(v, str) and re.fullmatch(r"[a-f0-9]{64}", v)}
    except (ValueError, TypeError, AttributeError):
        print("Invalid deployment ledger; treating all files as unknown.")
        return {}


def save_state(ftp, state: dict[str, str]) -> None:
    raw = json.dumps({"version": 1, "files": state}, sort_keys=True, separators=(",", ":")).encode()
    if len(raw) > STATE_LIMIT:
        raise ValueError("Deployment ledger exceeds size limit")
    ftp.storbinary("STOR " + STATE_NAME + ".__uploading__", io.BytesIO(raw))
    ftp.rename(STATE_NAME + ".__uploading__", STATE_NAME)


def upload_order(path: str) -> tuple[int, str]:
    if path == "robots.txt":
        return (4, path)
    if path == "sitemap.xml":
        return (3, path)
    if path == "blog/articles.json":
        return (2, path)
    if path in ("index.html", "templates.html", "blog/fa/index.html", "blog/en/index.html"):
        return (1, path)
    return (0, path)


def changed_paths(current: dict[str, str], previous: dict[str, str], force=False) -> list[str]:
    return sorted((p for p, sha in current.items() if force or previous.get(p) != sha), key=upload_order)


def main() -> None:
    parser = argparse.ArgumentParser(description="Verified incremental BioPlot FTPS deploy")
    parser.add_argument("--scope", choices=("full", "blog"), default="full")
    parser.add_argument("--force", action="store_true", help="Ignore ledger and upload all eligible files")
    args = parser.parse_args()
    host = require_env("FTP_HOST")
    user = require_env("FTP_USERNAME")
    password = require_env("FTP_PASSWORD")
    port = int(os.getenv("FTP_PORT") or "21")
    target = os.getenv("FTP_REMOTE_DIR") or "/"
    files = release_files(DIST, args.scope)
    current = {name: hash_file(path) for name, path in files.items()}
    context = ssl.create_default_context()
    ftp = None
    directory = None

    def connection():
        nonlocal ftp, directory
        if ftp is None:
            ftp = connect_ftp(host, port, user, password, context)
            directory = None
        return ftp

    def cd(path, create=False):
        nonlocal directory
        session = connection()
        if directory != path:
            remote_cd(session, path, create=create)
            directory = path
        return session

    def retry(action, label):
        nonlocal ftp, directory
        for attempt in range(1, MAX_UPLOAD_ATTEMPTS + 1):
            try:
                return action()
            except (OSError, EOFError, ftplib.error_temp) as exc:
                close_ftp(ftp)
                ftp = None
                directory = None
                if attempt == MAX_UPLOAD_ATTEMPTS:
                    raise RuntimeError(f"FTPS operation failed for {label}: {type(exc).__name__}") from exc
                time.sleep(RETRY_DELAYS_SECONDS[min(attempt-1, len(RETRY_DELAYS_SECONDS)-1)])

    try:
        previous = retry(lambda: load_state(cd(target)), "read ledger")
        pending = changed_paths(current, previous, args.force)
        skipped = len(files) - len(pending)
        bytes_to_send = sum(files[p].stat().st_size for p in pending)
        print(f"Scope={args.scope}: {len(pending)} changed, {skipped} unchanged, {bytes_to_send} bytes to transfer.", flush=True)
        if not pending:
            print("No changed files; deployment complete.")
            return
        # Commit a dirty ledger BEFORE writing any site file. If a transfer
        # fails (even during rollback), none of these paths can be falsely skipped.
        dirty = {p: sha for p, sha in previous.items() if p not in pending}
        retry(lambda: save_state(cd(target), dirty), "invalidate pending hashes")
        started = time.monotonic()
        for index, relative in enumerate(pending, 1):
            file = files[relative]
            parent = file.relative_to(DIST).parent.as_posix()
            remote = target if parent == "." else target.rstrip("/") + "/" + parent
            name = file.name
            atomic = name.endswith((".html", ".xml", ".json", ".txt"))
            upload_name = name + ".__uploading__" if atomic else name
            def transfer():
                session = cd(remote, create=True)
                with file.open("rb") as source:
                    session.storbinary("STOR " + upload_name, source, blocksize=131072)
                if atomic:
                    session.rename(upload_name, name)
            retry(transfer, relative)
            print(f"[{index}/{len(pending)}] {relative}", flush=True)
        # Keep hashes of out-of-scope files; a blog deployment must not
        # discard knowledge of the rest of the site.
        retry(lambda: save_state(cd(target), {**dirty, **current}), "commit ledger")
        print(f"Deployment complete: uploaded={len(pending)}, skipped={skipped}, bytes={bytes_to_send}, transfer_seconds={time.monotonic()-started:.1f}. No remote files deleted.")
    finally:
        if ftp is not None:
            try:
                ftp.quit()
            except (OSError, EOFError, ftplib.Error):
                close_ftp(ftp)


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(f"DEPLOY FAILED: {type(error).__name__}: {error}", file=sys.stderr)
        sys.exit(1)
