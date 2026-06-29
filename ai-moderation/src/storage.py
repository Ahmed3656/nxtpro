"""
storage.py — Video retrieval abstraction.

Currently resolves video_url values against a local `uploads/` folder at the
project root.  When cloud storage is available, replace the body of
`fetch_video` with the appropriate SDK call (e.g. Azure Blob, AWS S3, GCS)
without touching any other file.

Swap guide
----------
Local  → Cloud:
    1. Install the cloud SDK (e.g. `azure-storage-blob`, `boto3`, `google-cloud-storage`).
    2. Update VIDEO_SOURCE_MODE in your .env to "cloud".
    3. Fill in the `_fetch_from_cloud` function below.

That's it — no changes needed elsewhere.
"""

import logging
import os
import shutil
from pathlib import Path
from urllib.parse import urlparse

logger = logging.getLogger(__name__)

# ── Root of the project (one level above this file) ───────────────────────
_PROJECT_ROOT = Path(__file__).resolve().parent.parent

# ── Configure via .env: "local" (default) or "cloud" ─────────────────────
VIDEO_SOURCE_MODE = os.getenv("VIDEO_SOURCE_MODE", "local")
LOCAL_UPLOADS_DIR = Path(os.getenv("LOCAL_UPLOADS_DIR", str(_PROJECT_ROOT / "uploads")))
CLOUD_DOWNLOAD_TIMEOUT = int(os.getenv("VIDEO_DOWNLOAD_TIMEOUT", "120"))


# ── Public API ─────────────────────────────────────────────────────────────

def fetch_video(video_url: str, dest_path: str) -> None:
    """Copy / download the video identified by *video_url* to *dest_path*.

    Parameters
    ----------
    video_url:
        The URL exactly as received from the backend.
    dest_path:
        Absolute path to the (already-created) temp file that will receive
        the video bytes.
    """
    if VIDEO_SOURCE_MODE == "cloud":
        _fetch_from_cloud(video_url, dest_path)
    else:
        _fetch_from_local(video_url, dest_path)


# ── Local implementation ────────────────────────────────────────────────────

def _fetch_from_local(video_url: str, dest_path: str) -> None:
    """Resolve *video_url* to a file inside LOCAL_UPLOADS_DIR and copy it."""
    filename = Path(urlparse(video_url).path).name
    if not filename:
        raise ValueError(f"Cannot derive filename from URL: {video_url!r}")

    source = LOCAL_UPLOADS_DIR / filename
    if not source.exists():
        raise FileNotFoundError(
            f"Video '{filename}' not found in uploads folder ({LOCAL_UPLOADS_DIR}). "
            "Make sure the file is placed there before calling the endpoint."
        )

    shutil.copy2(str(source), dest_path)
    size = os.path.getsize(dest_path)
    logger.info("Fetched local video: %s → %d bytes", source.name, size)


# ── Cloud implementation (fill in when ready) ──────────────────────────────

def _fetch_from_cloud(video_url: str, dest_path: str) -> None:
    """Download *video_url* from cloud storage to *dest_path*.

    TODO: replace the placeholder below with your cloud SDK calls, e.g.:
        from azure.storage.blob import BlobClient
        blob = BlobClient.from_blob_url(video_url, credential=...)
        with open(dest_path, "wb") as f:
            f.write(blob.download_blob().readall())
    """
    raise NotImplementedError(
        "Cloud video fetching is not yet implemented. "
        "Set VIDEO_SOURCE_MODE=local in your .env or implement _fetch_from_cloud."
    )
