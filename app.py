from flask import Flask, request, jsonify
from flask_cors import CORS
import yt_dlp

# === SOUNDWAVE AUTO-SOUNDCLOUD BRIDGE ===
import re as _re_sw, json as _js_sw, urllib.parse as _up_sw, urllib.request as _ur_sw, yt_dlp as _yt_sw

_OrigSWYDL = _yt_sw.YoutubeDL
class _SoundWaveYDL(_OrigSWYDL):
    def extract_info(self, url, download=True, **kwargs):
        s_url = str(url).strip()
        try:
            return super().extract_info(s_url, download=download, **kwargs)
        except Exception as orig_err:
            vid = None
            m = _re_sw.search(r'(?:youtu\.be/|youtube\.com/(?:watch\?v=|shorts/|embed/))([A-Za-z0-9_-]{11})', s_url)
            if m:
                vid = m.group(1)
            elif not s_url.lower().startswith('http') and _re_sw.fullmatch(r'[A-Za-z0-9_-]{11}', s_url):
                vid = s_url
            if not vid:
                raise orig_err

            query = vid
            try:
                watch_u = 'https://youtube.com' + vid
                oe_u = 'https://youtube.com' + _up_sw.quote(watch_u, safe='')
                req = _ur_sw.Request(oe_u, headers={'User-Agent': 'Mozilla/5.0'})
                with _ur_sw.urlopen(req, timeout=6) as r:
                    meta = _js_sw.loads(r.read().decode('utf-8'))
                    t = meta.get('title', '').strip()
                    a = meta.get('author_name', '').replace('- Topic', '').strip()
                    if t:
                        query = f'{t} {a}'.strip()
            except Exception:
                pass

            res = super().extract_info(f'scsearch1:{query}', download=download, **kwargs)
            if isinstance(res, dict) and 'entries' in res and res['entries']:
                entry = res['entries'][0]
                entry['id'] = vid
                return entry
            return res

_yt_sw.YoutubeDL = _SoundWaveYDL
# === END SOUNDWAVE BRIDGE ===

import requests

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