#!/usr/bin/env python3
"""Publish AgentProof (X Layer TapeOut) to the public repo sandi215/agentproof.

Usage:
  python3 push-to-github.py --dry-run
  python3 push-to-github.py

Auth comes from the registered custom.github connection through
dynamic_credentials surrogates (same pattern as custom.github's
upload-repo.py). This script never reads, prints or stores any token.
The repo must already exist (created in the GitHub web UI first).
video/ is never uploaded (demo video lives on YouTube).
"""

from __future__ import annotations

import argparse
import base64
import json
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
from dynamic_credentials import (
    add_surrogate_to_request,
    read_json_response,
    DynamicCredentialError,
)

API_BASE = "https://api.github.com"
CONNECTOR_NAME = "custom.github"
ALLOWED_HOSTS = ["api.github.com"]
SOURCE_DIR = Path.home() / "workspace" / "hackathons" / "xlayer-tapeout"
OWNER = "sandi215"
REPO = "agentproof"
COMMIT_MESSAGE = "Add AgentProof — proof of work for AI agents on X Layer (TapeOut Accelerate)"

EXCLUDE_DIRS = {
    ".git", "node_modules", "video", "out", "cache", "broadcast", "lib",
}
EXCLUDE_FILES = {".env"}
EXCLUDE_SUFFIXES = {".log"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def api_request(method: str, path: str, payload: dict | None = None) -> dict:
    url = API_BASE + path
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    request = urllib.request.Request(url, data=data, method=method)
    request.add_header("Accept", "application/vnd.github+json")
    request.add_header("User-Agent", "muse-custom-github-connector")
    if data is not None:
        request.add_header("Content-Type", "application/json")
    add_surrogate_to_request(
        request, CONNECTOR_NAME, allowed_hosts=ALLOWED_HOSTS
    )
    opener = urllib.request.build_opener(NoRedirect())
    try:
        with opener.open(request, timeout=60) as response:
            return read_json_response(response)
    except urllib.error.HTTPError as err:
        try:
            body = json.loads(err.read().decode("utf-8", errors="replace"))
        except Exception:
            body = {"message": err.reason}
        raise RuntimeError(
            f"GitHub API {method} {path} returned HTTP {err.code}: "
            f"{body.get('message', err.reason)}"
        ) from err


def collect_files() -> list[str]:
    out: list[str] = []
    for path in sorted(SOURCE_DIR.rglob("*")):
        if not path.is_file():
            continue
        rel = path.relative_to(SOURCE_DIR)
        parts = rel.parts
        if any(p in EXCLUDE_DIRS for p in parts):
            continue
        if rel.name in EXCLUDE_FILES or path.suffix in EXCLUDE_SUFFIXES:
            continue
        if rel.name == ".gitmodules":
            continue
        out.append(str(rel))
    return out


def get_file_sha(owner: str, repo: str, path: str) -> str | None:
    try:
        current = api_request(
            "GET",
            f"/repos/{owner}/{repo}/contents/{urllib.parse.quote(path)}",
        )
    except RuntimeError as err:
        if "HTTP 404" in str(err):
            return None
        raise
    return current.get("sha")


def put_file(owner: str, repo: str, path: str, content_b64: str) -> dict:
    payload: dict = {"message": COMMIT_MESSAGE, "content": content_b64}
    try:
        return api_request(
            "PUT",
            f"/repos/{owner}/{repo}/contents/{urllib.parse.quote(path)}",
            payload,
        )
    except RuntimeError as err:
        if "HTTP 422" not in str(err):
            raise
        sha = get_file_sha(owner, repo, path)
        if not sha:
            raise
        payload["sha"] = sha
        return api_request(
            "PUT",
            f"/repos/{owner}/{repo}/contents/{urllib.parse.quote(path)}",
            payload,
        )


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args(argv)
    files = collect_files()
    if args.dry_run:
        total = 0
        print(f"dry run, would upload {len(files)} files to {OWNER}/{REPO}:")
        for rel in files:
            size = (SOURCE_DIR / rel).stat().st_size
            total += size
            print(f"  {rel} ({size} bytes)")
        print(f"total {total} bytes, no API calls made")
        return
    try:
        repo_info = api_request("GET", f"/repos/{OWNER}/{REPO}")
    except RuntimeError as err:
        print(f"error: {err}", file=sys.stderr)
        raise SystemExit(1) from err
    if repo_info.get("private"):
        print(f"warning: repo {OWNER}/{REPO} is private")
    uploaded = []
    for rel in files:
        raw = (SOURCE_DIR / rel).read_bytes()
        content_b64 = base64.b64encode(raw).decode("ascii")
        result = put_file(OWNER, REPO, rel, content_b64)
        content = result.get("content", {})
        uploaded.append(
            {"path": rel, "sha": content.get("sha"),
             "html_url": content.get("html_url")}
        )
        print(f"uploaded {rel}")
    print(
        json.dumps(
            {
                "repo": repo_info.get("full_name"),
                "html_url": repo_info.get("html_url"),
                "private": repo_info.get("private"),
                "uploaded": uploaded,
            },
            indent=2,
        )
    )


if __name__ == "__main__":
    try:
        main()
    except (RuntimeError, DynamicCredentialError) as err:
        print(f"error: {err}", file=sys.stderr)
        raise SystemExit(1) from err
