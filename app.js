var API_BASE = "https://p01--soundwave--82j2jxrd8ww7.code.run";
var FAV_KEY = "soundwave_favs_v1";
var searchTracks = [];
var favTracks = [];
var activeTab = "search";
var curIdx = -1;
var playingTag = "";
var isShuffle = false;
var isRepeat = false;
var wakeLock = null;
var animId = null;

var aud = document.getElementById("aud");
var trackList = document.getElementById("trackList");
var nowTitle = document.getElementById("nowTitle");
var svgPlay = document.getElementById("svgPlay");
var svgPause = document.getElementById("svgPause");
var seekBar = document.getElementById("seekBar");
var curTime = document.getElementById("curTime");
var durTime = document.getElementById("durTime");
var searchBox = document.getElementById("searchBox");
var srvStatus = document.getElementById("srvStatus");
var tabSearch = document.getElementById("tabSearch");
var tabFav = document.getElementById("tabFav");

function setPlayIcon(isPlaying) {
  svgPlay.style.display = isPlaying ? "none" : "block";
  svgPause.style.display = isPlaying ? "block" : "none";
}

function keepAlive() {
  try {
    if (navigator.wakeLock && !wakeLock) {
      navigator.wakeLock.request("screen").then(function(l) {
        wakeLock = l;
        l.addEventListener("release", function() { wakeLock = null; });
      }).catch(function() {});
    }
  } catch (e) {}
}

function setMediaInfo(tObj) {
  try {
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: tObj.name || "SoundWave",
        artist: tObj.artist || "SoundWave Player",
        album: "SoundWave Music"
      });
      navigator.mediaSession.playbackState = "playing";
      navigator.mediaSession.setActionHandler("play", function() { if (aud.paused) togglePlay(); });
      navigator.mediaSession.setActionHandler("pause", function() { if (!aud.paused) togglePlay(); });
      navigator.mediaSession.setActionHandler("nexttrack", function() { nextTrack(); });
      navigator.mediaSession.setActionHandler("previoustrack", function() { prevTrack(); });
    }
  } catch (e) {}
}

function loadFavs() {
  try {
    var raw = localStorage.getItem(FAV_KEY);
    favTracks = raw ? JSON.parse(raw) : [];
  } catch (e) {
    favTracks = [];
  }
  updateFavCount();
}

function saveFavs() {
  try {
    var clean = favTracks.map(function(t) {
      return { id: t.id, name: t.name, artist: t.artist };
    });
    localStorage.setItem(FAV_KEY, JSON.stringify(clean));
  } catch (e) {}
  updateFavCount();
}

function updateFavCount() {
  tabFav.textContent = "Favorit (" + favTracks.length + ")";
}

loadFavs();

function isFav(id) {
  if (!id) return false;
  for (var i = 0; i < favTracks.length; i++) {
    if (favTracks[i].id === id) return true;
  }
  return false;
}

function toggleFav(tObj) {
  if (!tObj || !tObj.id) return;
  var found = -1;
  for (var i = 0; i < favTracks.length; i++) {
    if (favTracks[i].id === tObj.id) { found = i; break; }
  }
  if (found >= 0) {
    favTracks.splice(found, 1);
    srvStatus.textContent = "Dihapus dari Favorit";
  } else {
    favTracks.unshift({ id: tObj.id, name: tObj.name, artist: tObj.artist, url: tObj.url || "" });
    srvStatus.textContent = "Disimpan ke Favorit";
  }
  srvStatus.style.color = "#22c55e";
  saveFavs();
  renderList();
}

function switchTab(tab) {
  activeTab = tab;
  tabSearch.className = "tabbtn" + (tab === "search" ? " active" : "");
  tabFav.className = "tabbtn" + (tab === "fav" ? " active" : "");
  renderList();
}

function getActiveList() {
  return activeTab === "fav" ? favTracks : searchTracks;
}

function httpGetJson(url, onOk, onErr) {
  var xhr = new XMLHttpRequest();
  xhr.open("GET", url, true);
  xhr.timeout = 12000;
  xhr.setRequestHeader("Accept", "application/json");
  xhr.setRequestHeader("ngrok-skip-browser-warning", "true");
  xhr.onreadystatechange = function() {
    if (xhr.readyState === 4) {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          onOk(JSON.parse(xhr.responseText));
        } catch (e) {
          onErr("Bukan JSON");
        }
      } else {
        onErr("HTTP " + xhr.status);
      }
    }
  };
  xhr.ontimeout = function() { onErr("Timeout"); };
  xhr.onerror = function() { onErr("Offline"); };
  xhr.send();
}

function checkServer() {
  srvStatus.textContent = "Mengecek server...";
  srvStatus.style.color = "#facc15";
  httpGetJson(API_BASE + "/api/search?q=peterpan", function() {
    srvStatus.textContent = "Aktif: Server Full Audio";
    srvStatus.style.color = "#22c55e";
  }, function(err) {
    srvStatus.textContent = "Server Offline (" + err + ")";
    srvStatus.style.color = "#f87171";
  });
}

function resetBars() {
  document.getElementById("wb0").style.height = "8px";
  document.getElementById("wb1").style.height = "16px";
  document.getElementById("wb2").style.height = "22px";
  document.getElementById("wb3").style.height = "12px";
  for (var j = 0; j < 5; j++) {
    document.getElementById("mb" + j).style.height = "4px";
  }
}

function animateWave() {
  if (aud.paused || aud.ended) {
    resetBars();
    animId = null;
    return;
  }
  var t = Date.now() / 130;
  for (var a = 0; a < 4; a++) {
    var wh = 6 + Math.round((Math.sin(t + a * 1.4) + 1) * 8);
    document.getElementById("wb" + a).style.height = wh + "px";
  }
  for (var b = 0; b < 5; b++) {
    var mh = 4 + Math.round((Math.cos(t * 1.2 + b * 1.1) + 1) * 6);
    document.getElementById("mb" + b).style.height = mh + "px";
  }
  animId = requestAnimationFrame(animateWave);
}

function startWave() {
  if (!animId) animId = requestAnimationFrame(animateWave);
}

function fmtTime(sec) {
  if (!isFinite(sec) || sec < 0) return "0:00";
  var m = Math.floor(sec / 60);
  var s = Math.floor(sec % 60);
  return m + ":" + (s < 10 ? "0" + s : s);
}

function renderList() {
  var list = getActiveList();
  if (list.length === 0) {
    if (activeTab === "fav") {
      trackList.innerHTML = "<div class='empty'>Belum ada lagu favorit. Tekan tombol <b>+ FAV</b> pada lagu hasil pencarian untuk menyimpannya.</div>";
    } else {
      trackList.innerHTML = "<div class='empty'>Tidak ada lagu berdurasi penuh ditemukan.</div>";
    }
    return;
  }
  trackList.innerHTML = "";
  list.forEach(function(itemObj, i) {
    var div = document.createElement("div");
    var isCur = (i === curIdx && playingTag === activeTab);
    div.className = "item" + (isCur ? " active" : "");
    var left = document.createElement("div");
    left.className = "item-info";
    var title = document.createElement("div");
    title.className = "item-title";
    title.textContent = itemObj.name;
    var sub = document.createElement("div");
    sub.className = "item-sub";
    sub.textContent = itemObj.artist;
    left.appendChild(title);
    left.appendChild(sub);

    var acts = document.createElement("div");
    acts.className = "item-acts";

    if (itemObj.id) {
      var fBtn = document.createElement("button");
      fBtn.type = "button";
      var saved = isFav(itemObj.id);
      fBtn.className = "favbtn" + (saved ? " on" : "");
      fBtn.textContent = saved ? "FAV" : "+ FAV";
      fBtn.onclick = function(ev) {
        ev.stopPropagation();
        toggleFav(itemObj);
      };
      acts.appendChild(fBtn);
    }

    var right = document.createElement("div");
    right.style.color = "#22c55e";
    right.style.fontWeight = "bold";
    right.style.fontSize = "12px";
    right.textContent = isCur ? "PLAYING" : "PLAY";
    acts.appendChild(right);

    div.appendChild(left);
    div.appendChild(acts);
    div.onclick = function() {
      playingTag = activeTab;
      playTrack(i);
    };
    trackList.appendChild(div);
  });
}

function runServerSearch() {
  var q = (searchBox.value || "").trim();
  if (!q) {
    switchTab("search");
    trackList.innerHTML = "<div class='empty'>Ketik judul lagu dulu lalu tekan Cari.</div>";
    return;
  }
  switchTab("search");
  srvStatus.textContent = "Mencari lagu penuh...";
  srvStatus.style.color = "#facc15";
  trackList.innerHTML = "<div class='empty'>Menyaring lagu penuh '" + q + "'...</div>";
  httpGetJson(API_BASE + "/api/search?q=" + encodeURIComponent(q), function(res) {
    var list = (res && res.tracks) ? res.tracks : [];
    searchTracks = [];
    if (playingTag === "search") curIdx = -1;
    list.forEach(function(row) {
      searchTracks.push({ id: row.id, name: row.name, artist: row.artist || "Full Audio", url: "" });
    });
    srvStatus.textContent = "Ditemukan " + searchTracks.length + " lagu penuh";
    srvStatus.style.color = "#22c55e";
    renderList();
  }, function() {
    srvStatus.textContent = "Gagal menghubungi server";
    srvStatus.style.color = "#f87171";
    trackList.innerHTML = "<div class='empty'>Pastikan Python & ngrok nyala di laptop.</div>";
  });
}

function getPlayList() {
  return playingTag === "fav" ? favTracks : searchTracks;
}

function removeAndSkip(idx) {
  var list = getPlayList();
  if (playingTag === "search") {
    list.splice(idx, 1);
  } else {
    idx = idx + 1;
  }
  curIdx = -1;
  renderList();
  if (list.length > 0 && idx < list.length) {
    playTrack(idx);
  } else if (list.length > 0) {
    playTrack(0);
  } else {
    nowTitle.textContent = "Semua lagu gagal dimuat";
    setPlayIcon(false);
    resetBars();
  }
}

function startAudio(idx, audioUrl) {
  var list = getPlayList();
  var tObj = list.slice(idx, idx + 1).pop();
  aud.src = audioUrl;
  aud.preload="auto"; aud.load(); setTimeout(function(){ aud.play().then(function() {
    if (isFinite(aud.duration) && aud.duration > 0 && aud.duration < 45) {
      aud.pause();
      removeAndSkip(idx);
      return;
    }
    nowTitle.textContent = tObj.name;
    setPlayIcon(true);
    startWave();
    setMediaInfo(tObj);
    keepAlive();
  }).catch(function() { removeAndSkip(idx); }); }, 600);
}

function playTrack(idx) {
  var list = getPlayList();
  if (idx < 0 || idx >= list.length) return;
  curIdx = idx;
  renderList();
var tObj = list.slice(idx, idx + 1).pop();
nowTitle.textContent = "Memuat: " + tObj.name;
if (tObj.url) {
startAudio(idx, tObj.url);
return;
}
httpGetJson(API_BASE + "/api/stream?id=" + encodeURIComponent(tObj.id), function(res) {
if (res && res.url) {
tObj.url = res.url;
startAudio(idx, res.url);
} else {
removeAndSkip(idx);
}
}, function() {
removeAndSkip(idx);
});
}
function handleFiles(files) {
if (!files || files.length === 0) return;
switchTab("search");
playingTag = "search";
Array.prototype.slice.call(files).forEach(function(f) {
var cleanName = f.name;
var dot = cleanName.lastIndexOf(".");
if (dot > 0) cleanName = cleanName.substring(0, dot);
searchTracks.unshift({ id: "", name: cleanName, artist: "Memori Perangkat", url: URL.createObjectURL(f) });
});
renderList();
playTrack(0);
}
function togglePlay() {
var list = getPlayList();
if (list.length === 0) {
playingTag = activeTab;
list = getPlayList();
}
if (list.length === 0) { document.getElementById("fileInput").click(); return; }
if (curIdx === -1) { playTrack(0); return; }
if (aud.paused) {
aud.play();
setPlayIcon(true);
startWave();
try { navigator.mediaSession.playbackState = "playing"; } catch (e) {}
} else {
aud.pause();
setPlayIcon(false);
resetBars();
try { navigator.mediaSession.playbackState = "paused"; } catch (e) {}
}
}
function nextTrack() {
var list = getPlayList();
if (list.length === 0) return;
if (isShuffle) playTrack(Math.floor(Math.random() * list.length));
else playTrack((curIdx + 1) % list.length);
}
function prevTrack() {
var list = getPlayList();
if (list.length === 0) return;
playTrack((curIdx - 1 + list.length) % list.length);
}
function toggleShuffle() {
isShuffle = !isShuffle;
document.getElementById("shufBtn").className = "cbtn" + (isShuffle ? " on" : "");
}
function toggleRepeat() {
isRepeat = !isRepeat;
document.getElementById("repBtn").className = "cbtn" + (isRepeat ? " on" : "");
}
function seekAudio(val) {
if (aud.duration) aud.currentTime = (val / 100) * aud.duration;
}
aud.ontimeupdate = function() {
if (aud.duration) {
var list = getPlayList();
if (aud.duration < 45 && curIdx >= 0 && list[curIdx] && list[curIdx].id) {
aud.pause();
removeAndSkip(curIdx);
return;
}
seekBar.value = (aud.currentTime / aud.duration) * 100;
curTime.textContent = fmtTime(aud.currentTime);
durTime.textContent = fmtTime(aud.duration);
}
};
aud.onended = function() {
resetBars();
setPlayIcon(false);
if (isRepeat) playTrack(curIdx);
else nextTrack();
};
srvStatus.textContent = "V30: SIAP";
srvStatus.style.color = "#22c55e";




/* === PLUGIN MARQUEE & SYSTEM MEDIA PLAYER (NON-INTRUSIVE) === */
(function() {
  function attachMarquee(el) {
    if (!el) return;
    if (!el.classList.contains("sw-mq-box")) {
      el.classList.add("sw-mq-box");
    }
    var rawText = (el.textContent || "").trim();
    if (!rawText) return;
    el.innerHTML = '<span class="sw-mq-inner">' + rawText + '</span>';
    var inner = el.querySelector(".sw-mq-inner");
    setTimeout(function() {
      var overflow = inner.scrollWidth - el.clientWidth;
      if (overflow > 6) {
        inner.style.setProperty("--sw-dist", "-" + (overflow + 20) + "px");
        inner.classList.add("run");
      }
    }, 80);
  }

  var nt = document.getElementById("nowTitle");
  if (nt) {
    var obs = new MutationObserver(function(muts) {
      obs.disconnect();
      attachMarquee(nt);
      obs.observe(nt, { childList: true, characterData: true, subtree: true });
    });
    attachMarquee(nt);
    obs.observe(nt, { childList: true, characterData: true, subtree: true });
  }

  var tl = document.getElementById("trackList");
  if (tl) {
    var listObs = new MutationObserver(function() {
      var items = tl.querySelectorAll(".item-title");
      for (var i = 0; i < items.length; i++) {
        if (!items[i].querySelector(".sw-mq-inner")) {
          attachMarquee(items[i]);
        }
      }
    });
    listObs.observe(tl, { childList: true });
  }

  var audioEl = document.getElementById("aud");
  var lastSync = 0;

  function pushMediaNotification(force) {
    try {
      if (!window.AndroidMedia || !window.AndroidMedia.updateMedia) return;
      var now = Date.now();
      if (!force && (now - lastSync) < 900) return;
      lastSync = now;

      var titleTxt = "SoundWave";
      var artistTxt = "SoundWave Player";
      if (typeof getPlayList === "function" && typeof curIdx !== "undefined" && curIdx >= 0) {
        var pl = getPlayList();
        if (pl && pl[curIdx]) {
          titleTxt = pl[curIdx].name || titleTxt;
          artistTxt = pl[curIdx].artist || artistTxt;
        }
      }
      var posMs = (audioEl && isFinite(audioEl.currentTime)) ? Math.floor(audioEl.currentTime * 1000) : 0;
      var durMs = (audioEl && isFinite(audioEl.duration) && audioEl.duration > 0) ? Math.floor(audioEl.duration * 1000) : 0;
      var playing = audioEl ? (!audioEl.paused && !audioEl.ended) : false;

      window.AndroidMedia.updateMedia(titleTxt, artistTxt, playing, posMs, durMs);
    } catch (e) {}
  }

  if (audioEl) {
    audioEl.addEventListener("play", function() { pushMediaNotification(true); });
    audioEl.addEventListener("pause", function() { pushMediaNotification(true); });
    audioEl.addEventListener("loadedmetadata", function() { pushMediaNotification(true); });
    audioEl.addEventListener("seeked", function() { pushMediaNotification(true); });
    audioEl.addEventListener("timeupdate", function() { pushMediaNotification(false); });
  }
})();

// === CLEANUP MEDIA SESSION ON APP CLOSE ===
window.addEventListener('pagehide', function() {
    document.querySelectorAll('audio').forEach(function(a) { a.pause(); a.removeAttribute('src'); a.load(); });
    if ('mediaSession' in navigator) {
        navigator.mediaSession.playbackState = 'none';
        navigator.mediaSession.metadata = null;
    }
});