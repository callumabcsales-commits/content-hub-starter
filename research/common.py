"""
Shared by every research script: where things live, your keys, the database, and the outside calls
(Apify for Instagram, Groq for transcripts, Gemini for watching video). Standard library only.

Paths (the app sets these; run by hand they default to the repo):
  HUB_DATA_DIR   data folder (research.db, thumbs/, logs, reports)   default: <repo>/data
  HUB_ENV_FILE   your keys                                            default: <repo>/.env.local
"""

import json
import os
import shutil
import sqlite3
import subprocess
import time
import urllib.error
import urllib.parse
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
DATA = os.environ.get("HUB_DATA_DIR") or os.path.join(ROOT, "data")
DB = os.path.join(DATA, "research.db")
ENV_FILE = os.environ.get("HUB_ENV_FILE") or os.path.join(ROOT, ".env.local")
CREATORS = os.path.join(ROOT, "creators.txt")
CONFIG = os.path.join(ROOT, "content.config.json")
PROFILE_DIR = os.path.join(ROOT, "profile")

APIFY_ACTOR = "apify~instagram-scraper"
GEMINI_API = "https://generativelanguage.googleapis.com"
GEMINI_MODEL = "gemini-flash-latest"


def now():
    return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def keys():
    """Your keys from .env.local (the Connections page writes it). Real environment variables win."""
    out = {}
    if os.path.exists(ENV_FILE):
        for line in open(ENV_FILE, encoding="utf-8"):
            if "=" in line and not line.lstrip().startswith("#"):
                k, v = line.split("=", 1)
                out[k.strip()] = v.strip().strip("'\"")
    for k in ("APIFY_API_TOKEN", "GROQ_API_KEY", "GEMINI_API_KEY"):
        if os.environ.get(k):
            out[k] = os.environ[k]
    return out


def need(k, name):
    if not k.get(name):
        raise SystemExit(f"No {name} yet. Add it on the Connections page.")
    return k[name]


def config():
    return json.load(open(CONFIG, encoding="utf-8"))


def handles():
    if not os.path.exists(CREATORS):
        return []
    return [l.strip().lstrip("@").lower() for l in open(CREATORS, encoding="utf-8") if l.strip() and not l.strip().startswith("#")]


def profile_text():
    """Who the user is and who their content is for (profile/*.md), for prompts. Empty when not filled in."""
    parts = []
    for name in ("me.md", "voice.md"):
        p = os.path.join(PROFILE_DIR, name)
        if os.path.exists(p):
            text = open(p, encoding="utf-8").read().strip()
            if text and "FILL ME IN" not in text:
                parts.append(text)
    return "\n\n".join(parts)


SCHEMA = """
create table if not exists creators (
  handle text primary key, name text, followers integer, median_views real,
  reels_checked integer, last_scanned text, profile_picture_url text);
create table if not exists reels (
  permalink text primary key, handle text, posted_at text, views integer, likes integer, comments integer,
  multiple real, caption text, status text, transcript text, transcript_source text, segments text,
  thumbnail_url text, hook text, hook_why text, format text, structure text, angle text, cta text,
  scanned_at text, first_seen text, low_engagement integer);
create table if not exists visual (
  permalink text primary key, status text not null, model text, result text, error text,
  usage text, started_at text, watched_at text);
create table if not exists creator_posts (
  permalink text primary key, handle text not null, posted_at text, kind text,
  views integer, likes integer, comments integer, caption text,
  status text not null, result text, error text, usage text, watched_at text);
create table if not exists creator_breakdown (
  handle text primary key, status text not null, step text, posts integer, watched integer,
  bio text, website text, followers integer, result text, error text, model text, usage text,
  started_at text, finished_at text);
create table if not exists groq_usage (at real, seconds real);
create table if not exists hook_patterns (
  permalink text primary key, handle text, multiple real, opening text, opening_source text,
  pattern text, signals text, why text, is_3x integer, classified_at text);
"""


def db():
    os.makedirs(DATA, exist_ok=True)
    con = sqlite3.connect(DB, timeout=30, check_same_thread=False)
    con.executescript(SCHEMA)
    return con


def canon(url):
    """One spelling per post: https://www.instagram.com/p/<code>/ (Instagram serves /reel/ and /p/ for the same post)."""
    code = (url or "").split("?")[0].rstrip("/").split("/")[-1]
    return f"https://www.instagram.com/p/{code}/" if code else url


def download(url, path):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
    with urllib.request.urlopen(req, timeout=180) as r, open(path, "wb") as f:
        shutil.copyfileobj(r, f)


def save_image(url, name):
    """A small local copy of a thumbnail or profile picture (Instagram's links expire in days). Returns thumbs/<name>.jpg or None."""
    if not url:
        return None
    rel = os.path.join("thumbs", name + ".jpg")
    path = os.path.join(DATA, rel)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        try:
            download(url, path)
            if shutil.which("sips"):  # macOS: shrink to 480px
                subprocess.run(["sips", "-Z", "480", path], capture_output=True, timeout=60)
        except Exception:
            return None
    return rel


# ── Apify: Instagram ────────────────────────────────────────────────────────

def apify(token, payload, timeout=600):
    """Run the Instagram Scraper actor and return its items. Apify bills per result (see README for costs)."""
    url = f"https://api.apify.com/v2/acts/{APIFY_ACTOR}/run-sync-get-dataset-items?timeout={timeout - 30}"
    req = urllib.request.Request(url, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json", "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        if e.code == 401:
            raise SystemExit("Apify refused the token. Check it on the Connections page.")
        if e.code == 402:
            raise SystemExit("Apify says the account is out of credit.")
        raise


def profiles(token, hs):
    """{handle: profile} with followers, name, bio, link, picture."""
    items = apify(token, {"directUrls": [f"https://www.instagram.com/{h}/" for h in hs], "resultsType": "details", "resultsLimit": 1})
    return {str(i.get("username", "")).lower(): i for i in items if i.get("username")}


def posts(token, hs, limit):
    """{handle: [post, ...]} newest first, up to `limit` each. One Apify run for every handle."""
    items = apify(token, {"directUrls": [f"https://www.instagram.com/{h}/" for h in hs], "resultsType": "posts",
                          "resultsLimit": limit, "addParentData": False})
    out = {h: [] for h in hs}
    for i in items:
        h = str(i.get("ownerUsername", "")).lower()
        if h in out and i.get("url"):
            out[h].append(i)
    for h in out:
        out[h].sort(key=lambda p: p.get("timestamp") or "", reverse=True)
    return out


def is_reel(p):
    return p.get("type") == "Video" or p.get("productType") == "clips"


def views_of(p):
    return p.get("videoPlayCount") or p.get("videoViewCount")


def video_urls(token, links):
    """{permalink: video file url} for specific posts (their links expire, so fetch right before use)."""
    found = {}
    for i in range(0, len(links), 20):
        batch = links[i:i + 20]
        items = apify(token, {"directUrls": batch, "resultsType": "posts", "resultsLimit": 1, "addParentData": False})
        for it in items:
            code = it.get("shortCode")
            for p in batch:
                if it.get("videoUrl") and code and canon(p) == canon(code):
                    found[p] = it["videoUrl"]
    return found


# ── Gemini: watching video ──────────────────────────────────────────────────

def gemini_upload(key, path, mime="video/mp4"):
    size = os.path.getsize(path)
    start = urllib.request.Request(
        f"{GEMINI_API}/upload/v1beta/files?key={key}", method="POST",
        data=json.dumps({"file": {"display_name": os.path.basename(path)}}).encode(),
        headers={"X-Goog-Upload-Protocol": "resumable", "X-Goog-Upload-Command": "start",
                 "X-Goog-Upload-Header-Content-Length": str(size),
                 "X-Goog-Upload-Header-Content-Type": mime, "Content-Type": "application/json"})
    with urllib.request.urlopen(start, timeout=60) as r:
        url = r.headers["X-Goog-Upload-URL"]
    with open(path, "rb") as f:
        put = urllib.request.Request(url, method="POST", data=f.read(), headers={
            "X-Goog-Upload-Offset": "0", "X-Goog-Upload-Command": "upload, finalize", "Content-Length": str(size)})
    with urllib.request.urlopen(put, timeout=300) as r:
        info = json.load(r)["file"]
    for _ in range(60):
        if info.get("state") == "ACTIVE":
            return info
        if info.get("state") == "FAILED":
            raise RuntimeError("Gemini could not process the video")
        time.sleep(3)
        with urllib.request.urlopen(f"{GEMINI_API}/v1beta/{info['name']}?key={key}", timeout=60) as r:
            info = json.load(r)
    raise RuntimeError("Gemini took too long to process the video")


def gemini_delete(key, info):
    try:
        urllib.request.urlopen(urllib.request.Request(f"{GEMINI_API}/v1beta/{info['name']}?key={key}", method="DELETE"), timeout=60)
    except Exception:
        pass


def gemini_json(key, parts, model=GEMINI_MODEL):
    """Ask Gemini for JSON. Returns (answer, usage, model version). Retries broken JSON up to 3 times."""
    body = {"contents": [{"parts": parts}],
            "generationConfig": {"responseMimeType": "application/json", "mediaResolution": "MEDIA_RESOLUTION_HIGH"}}
    req = urllib.request.Request(f"{GEMINI_API}/v1beta/models/{model}:generateContent?key={key}",
                                 data=json.dumps(body).encode(), headers={"Content-Type": "application/json"})
    for attempt in range(3):
        with urllib.request.urlopen(req, timeout=600) as r:
            d = json.load(r)
        try:
            return json.loads(d["candidates"][0]["content"]["parts"][-1]["text"]), d.get("usageMetadata", {}), d.get("modelVersion", model)
        except (json.JSONDecodeError, KeyError, IndexError):
            if attempt == 2:
                raise RuntimeError("Gemini's answer could not be read")


def video_part(info, fps=3):
    return {"file_data": {"mime_type": "video/mp4", "file_uri": info["uri"]}, "video_metadata": {"fps": fps}}


# ── Claude Code: writing ────────────────────────────────────────────────────

def claude_json(prompt, timeout=900):
    """Run Claude Code (`claude -p`, on the user's own Claude plan) and return the JSON object in its answer."""
    if not shutil.which(os.environ.get("CLAUDE_BIN", "claude")):
        raise RuntimeError("Claude Code is not installed (the claude command). See the README.")
    out = subprocess.run([os.environ.get("CLAUDE_BIN", "claude"), "-p", "--output-format", "json", "--max-turns", "3", "--strict-mcp-config"],
                         input=prompt, capture_output=True, text=True, timeout=timeout, cwd=ROOT)
    try:
        answer = json.loads(out.stdout)
    except ValueError:
        raise RuntimeError(f"Claude failed: {(out.stderr or out.stdout).strip()[:300]}")
    result = answer.get("result", "")
    if out.returncode != 0 or answer.get("is_error"):
        hint = " Run claude in a terminal and sign in again." if "authenticate" in result.lower() else ""
        raise RuntimeError(f"Claude failed: {result[:300]}.{hint}")
    start, end = result.find("{"), result.rfind("}")
    if start < 0:
        raise RuntimeError("Claude's answer had no JSON")
    return json.loads(result[start:end + 1])
