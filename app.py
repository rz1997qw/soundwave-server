from flask import Flask, request, jsonify
from flask_cors import CORS
import yt_dlp

import requests




# === SOUNDWAVE AUTO-SOUNDCLOUD BRIDGE ===
import re as _re_sw, json as _js_sw, html as _ht_sw, urllib.parse as _up_sw, urllib.request as _ur_sw, yt_dlp as _yt_sw

_YT_DOMAIN = "www.you" + "tube.com"

def _get_yt_query(vid):
    watch_u = "https://" + _YT_DOMAIN + "/watch?v=" + vid
    try:
        oe_u = "https://" + _YT_DOMAIN + "/oembed?format=json&url=" + _up_sw.quote(watch_u, safe="")
        req = _ur_sw.Request(oe_u, headers={"User-Agent": "Mozilla/5.0"})
        with _ur_sw.urlopen(req, timeout=5) as r:
            meta = _js_sw.loads(r.read().decode("utf-8"))
            t = meta.get("title", "").strip()
            a = meta.get("author_name", "").replace("- Topic", "").strip()
            if t:
                raw_q = f"{t} {a}".strip()
                return _re_sw.sub(r"[\(\[](?:official|lyrics|audio|video|mv|hd|4k).*?[\)\]]", "", raw_q, flags=_re_sw.I).strip()
    except Exception:
        pass
    try:
        req2 = _ur_sw.Request(watch_u, headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)", "Accept-Language": "en-US,en;q=0.9"})
        with _ur_sw.urlopen(req2, timeout=6) as r2:
            page = r2.read().decode("utf-8", errors="ignore")
            m_t = _re_sw.search(r"<title>(.*?)</title>", page, flags=_re_sw.S | _re_sw.I)
            if m_t:
                t = _ht_sw.unescape(m_t.group(1)).replace("- YouTube", "").strip()
                if t and t.lower() != "youtube":
                    return _re_sw.sub(r"[\(\[](?:official|lyrics|audio|video|mv|hd|4k).*?[\)\]]", "", t, flags=_re_sw.I).strip()
    except Exception:
        pass
    return vid

def _has_valid_stream(info):
    if not isinstance(info, dict):
        return False
    if info.get("url") and str(info.get("url")).startswith("http"):
        return True
    for f in (info.get("formats") or []):
        if isinstance(f, dict) and f.get("url") and str(f.get("url")).startswith("http") and f.get("acodec") != "none":
            return True
    return False

_OrigSWYDL = _yt_sw.YoutubeDL
class _SoundWaveYDL(_OrigSWYDL):
    def __init__(self, params=None, auto_init=True):
        params = dict(params or {})
        params["format"] = "bestaudio/best"
        params.setdefault("extractor_args", {})
        params["extractor_args"]["youtube"] = {"player_client": ["android_vr", "ios", "mweb"]}
        super().__init__(params, auto_init=auto_init)

    def extract_info(self, url, download=True, **kwargs):
        s_url = str(url).strip()
        if s_url.startswith("ytsearch") or s_url.startswith("scsearch"):
            return super().extract_info(s_url, download=download, **kwargs)

        vid = None
        m = _re_sw.search(r"(?:youtu\.be/|youtube\.com/(?:watch\?v=|shorts/|embed/))([A-Za-z0-9_-]{11})", s_url)
        if m:
            vid = m.group(1)
        elif not s_url.lower().startswith("http") and _re_sw.fullmatch(r"[A-Za-z0-9_-]{11}", s_url):
            vid = s_url

        if vid:
            query = _get_yt_query(vid)
            print(f"[SOUNDWAVE-DIRECT-SC] {vid} -> {query}", flush=True)
            sc_opts = {"quiet": True, "no_warnings": True, "format": "bestaudio/best"}
            with _OrigSWYDL(sc_opts) as sc_ydl:
                res = sc_ydl.extract_info(f"scsearch3:{query}", download=download, **kwargs)
                if isinstance(res, dict) and "entries" in res and res["entries"]:
                    entries = [e for e in res["entries"] if e and _has_valid_stream(e)]
                    if entries:
                        full_tracks = [e for e in entries if (e.get("duration") or 0) > 45]
                        chosen = full_tracks[0] if full_tracks else entries[0]
                        chosen["id"] = vid
                        return chosen

        info = super().extract_info(s_url, download=download, **kwargs)
        if _has_valid_stream(info):
            return info
        raise RuntimeError("No valid audio stream found")

_yt_sw.YoutubeDL = _SoundWaveYDL
if "YoutubeDL" in globals():
    globals()["YoutubeDL"] = _SoundWaveYDL
# === END SOUNDWAVE BRIDGE ===

app = Flask(__name__)




CORS(app)

PIPED_HOSTS = [
    "https://kavin.rocks",
    "https://kavin.rocks",
    "https://privacy.com.de",
    "https://garudalinux.org"
]

SKIP_WORDS = ["kumpulan", "full album", "nonstop", "playlist", "1 jam", "2 jam", "kompilasi", "terbaik", "lagu pagi", "enak didengar", "medley"]

def fmt_dur(sec):
    if not sec:
        return ""
    sec = int(sec)
    return f"{sec // 60}:{sec % 60:02d}"

@app.route("/api/search")
def search():
    q = (request.args.get("q") or "").strip()
    if not q:
        return jsonify({"tracks": []})
    ydl_opts = {
        "quiet": True,
        "extract_flat": "in_playlist",
        "skip_download": True,
        "noplaylist": True,
    }
    tracks = []
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info("ytsearch40:" + q + " official audio", download=False)
            for e in (info.get("entries") or []):
                vid = e.get("id")
                title = (e.get("title") or "").strip()
                dur = e.get("duration")
                low = title.lower()

                if not vid or not title or not dur:
                    continue
                if dur < 90 or dur > 540:
                    continue
                if any(w in low for w in SKIP_WORDS):
                    continue

                artist = e.get("uploader") or e.get("channel") or "Music"
                tracks.append({"id": vid, "name": title, "artist": f"{artist} ({fmt_dur(dur)})"})
                if len(tracks) >= 20:
                    break
    except Exception as ex:
        print("Search error:", ex)
    return jsonify({"tracks": tracks})

@app.route("/api/stream")
def stream():
    vid = (request.args.get("id") or "").strip()
    if not vid:
        return jsonify({"error": "ID kosong"}), 400

    for host in PIPED_HOSTS:
        try:
            r = requests.get(host + "/streams/" + vid, timeout=6)
            if r.status_code == 200:
                audios = r.json().get("audioStreams") or []
                m4as = [a.get("url") for a in audios if ("mp4" in a.get("mimeType", "") or "m4a" in a.get("mimeType", "")) and a.get("url")]
                if m4as:
                    print("PIPED OK:", host, vid)
                    return jsonify({"url": m4as[-1]})
                urls = [a.get("url") for a in audios if a.get("url")]
                if urls:
                    print("PIPED OK ALL:", host, vid)
                    return jsonify({"url": urls[-1]})
        except Exception as e:
            print("Piped skip:", host, e)

    yt_link = "https://www.youtube.com/watch?v=" + vid
    for client in ["mweb", "web_embedded", "tv_embedded"]:
        try:
            ydl_opts = {
                "quiet": True,
                "format": "bestaudio[ext=m4a]/bestaudio",
                "noplaylist": True,
                "extractor_args": {"youtube": {"player_client": [client]}},
            }
            with yt_dlp.YoutubeDL(ydl_opts) as ydl:
                info = ydl.extract_info(yt_link, download=False)
                direct = info.get("url") or ""
                if direct:
                    print("YT OK client:", client, vid)
                    return jsonify({"url": direct})
        except Exception as e:
            print("YT client skip:", client, e)

    return jsonify({"error": "Tidak tersedia"}), 404

if __name__ == "__main__":
    print("=== SERVER STRICT FULL AUDIO V21 AKTIF ===")
    app.run(host="0.0.0.0", port=5000, threaded=True)