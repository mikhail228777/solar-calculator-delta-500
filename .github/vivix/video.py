"""One 5-second Vivix W1.2 shot. No retries on uploads or paid submissions."""
import http.client
import json
import os
from pathlib import Path
import re
import secrets
import sys
import time
from urllib.parse import urlsplit

JOB = Path("vivix-job.json")
MOVIE = Path("vivix-solar.mp4")
API = "api.vivix.ai"
MAX_SIZE = 64 * 1024 * 1024


def fail(reason):
    raise SystemExit("::error::" + reason)


def api(token, path, body=None, mime="application/json"):
    conn = http.client.HTTPSConnection(API, timeout=90)
    try:
        # Fixed origin only. No redirects, raw API bodies or signed links in logs.
        conn.request("GET" if body is None else "POST", path, body, {
            "Authorization": "Bearer " + token,
            "Content-Type": mime,
            "Accept": "application/json",
        })
        response = conn.getresponse()
        if response.status >= 300:
            fail(f"Vivix {path.split('/')[2]} HTTP {response.status}")
        data = json.loads(response.read(1024 * 1024))
        code = data.get("code")
        if code != 0:
            fail(f"Vivix {path.split('/')[2]} error code {code if type(code) is int else 'unknown'}")
        return data["data"]
    finally:
        conn.close()


def upload(token, name):
    if not re.fullmatch(r"[a-zA-Z0-9_-]+\.(?:webp|jpeg|jpg|png)", name):
        fail("Invalid reference name")
    path = Path("media", name)
    if path.is_symlink() or path.resolve().parent != Path.cwd() / "media" or not 1 <= path.stat().st_size <= 10000000:
        fail("Invalid reference")
    boundary = secrets.token_hex(24)
    mime = {"jpg": "jpeg"}.get(path.suffix[1:], path.suffix[1:])
    head = (f'--{boundary}\r\nContent-Disposition: form-data; name="file"; filename="{name}"\r\n'
            f'Content-Type: image/{mime}\r\n\r\n')
    body = head.encode() + path.read_bytes() + f"\r\n--{boundary}--\r\n".encode()
    return api(token, "/v1/files/images", body, "multipart/form-data; boundary=" + boundary)["url"]


def validate_id(value):
    if not isinstance(value, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,160}", value):
        fail("No valid job ID. Check Vivix history before creating another job.")
    return value


def prepare(token):
    config = json.loads(Path(".github/vivix/request.json").read_text())
    if config["action"] == "resume":
        job_id = json.loads(Path("recovered/vivix-job.json").read_text())["job_id"]
    elif config["action"] == "generate":
        if not 1 <= len(config["prompt"].strip()) <= 1800:
            fail("Invalid prompt")
        print("Uploading reference", flush=True)
        reference = upload(token, config["image"])
        job = {"prompt": config["prompt"], "first_frame_image": reference,
               "aspect_ratio": "16:9", "duration": 5, "resolution": "720p"}
        body = {"model": "vivix-w1.2-fast", "pe_mode": "standard", "jobs": [job]}
        print("Requesting one 5s 720p clip", flush=True)
        response = api(token, "/v1/videos/jobs", json.dumps(body).encode())
        job_id = response["results"][0]["job_id"]
    else:
        fail("Choose generate or resume")
    JOB.write_text(json.dumps({"job_id": validate_id(job_id)}))


def download(url):
    dest = urlsplit(url)
    if dest.scheme != "https" or dest.hostname not in ("static.vivi-x.ai", "clipgen-us.vivi-x.ai", "clipgen-us.vivix.ai", "static.vivix.ai") or dest.port not in (443, None):
        host = dest.hostname or ""
        if re.fullmatch(r"[0-9a-z.-]{1,120}", host):
            print("Media host:", host, flush=True)
        fail("Unrecognized media origin. Resume after checking the CDN.")
    # No Vivix credentials on media requests, even for trusted CDNs.
    conn = http.client.HTTPSConnection(dest.hostname, timeout=90)
    try:
        conn.request("GET", dest.path + ("?" + dest.query if dest.query else ""))
        r = conn.getresponse()
        if r.status != 200:
            fail(f"Media HTTP {r.status}")
        content = r.read(MAX_SIZE + 1)
        if len(content) > MAX_SIZE or content[4:8] != b"ftyp":
            fail("Invalid MP4")
        MOVIE.write_bytes(content)
    finally:
        conn.close()


def wait_for_movie(token):
    job_id = validate_id(json.loads(JOB.read_text())["job_id"])
    deadline = time.monotonic() + 1500
    last = None
    while time.monotonic() < deadline:
        job = api(token, "/v1/videos/jobs/" + job_id)
        if job.get("job_id", job_id) != job_id:
            fail("Job mismatch")
        status = job["status"]
        if status == "succeeded":
            download(job["video_url"])
            return
        if status not in ("queued", "processing", "pending", "running", "submitted"):
            fail("Vivix stopped processing. Check the existing job in Vivix.")
        if status != last:
            print(status, flush=True)
            last = status
        time.sleep(10)
    fail("Wait expired. Resume with the saved job ID.")


if __name__ == "__main__":
    try:
        key = os.environ.pop("VIVIX_TOKEN", "").strip()
        if not key or not key.isascii() or not key.isprintable() or " " in key:
            fail("Check VIVIX secret")
        {"prepare": prepare, "download": wait_for_movie}[sys.argv[1]](key)
    except Exception as error:
        fail(f"{type(error).__name__}. Check existing jobs before any new submission.")
