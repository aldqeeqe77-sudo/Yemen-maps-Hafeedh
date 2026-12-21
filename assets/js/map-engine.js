(function () {
  const state = {
    map: null,
    baseLayer: null,
    baseKey: "osm",
    gpsMarker: null,
    gpsCircle: null,
    waypoints: [],
    track: [],
    trackLine: null,
    trackRecording: false,
    measureLine: null,
    measurePoints: [],
    measureMode: false,
    polygonMode: false,
    polygonPoints: [],
    circleMode: false
  };

  async function openDB() {
    return new Promise(resolve => {
      const req = indexedDB.open(YMConfig.dbName, YMConfig.dbVersion);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains("tiles")) db.createObjectStore("tiles", { keyPath: "key" });
        if (!db.objectStoreNames.contains("state")) db.createObjectStore("state", { keyPath: "id" });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    });
  }

  async function putStore(store, value) {
    const db = await openDB();
    if (!db) return false;
    return new Promise(resolve => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).put(value);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  async function getStore(store, id) {
    const db = await openDB();
    if (!db) return null;
    return new Promise(resolve => {
      const req = db.transaction(store, "readonly").objectStore(store).get(id);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  }

  async function clearStore(store) {
    const db = await openDB();
    if (!db) return false;
    return new Promise(resolve => {
      const tx = db.transaction(store, "readwrite");
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    });
  }

  async function cacheTile(key, z, x, y, blob) {
    await putStore("tiles", { key: `${key}|${z}|${x}|${y}`, data: await blob.arrayBuffer(), savedAt: Date.now() });
  }

  async function getCachedTile(key, z, x, y) {
    const db = await openDB();
    if (!db) return null;
    return new Promise(resolve => {
      const req = db.transaction("tiles", "readonly").objectStore("tiles").get(`${key}|${z}|${x}|${y}`);
      req.onsuccess = () => resolve(req.result?.data ? new Blob([req.result.data], { type: "image/png" }) : null);
      req.onerror = () => resolve(null);
    });
  }

  function tileTemplate(url, subdomain, z, x, y) {
    return L.Util.template(url, { s: subdomain, z, x, y });
  }

  function latLngToTile(lat, lng, z) {
    const n = 2 ** z;
    const x = Math.floor((lng + 180) / 360 * n);
    const latRad = lat * Math.PI / 180;
    const y = Math.floor((1 - Math.asinh(Math.tan(latRad)) / Math.PI) / 2 * n);
    return { x, y };
  }

  function makeTileLayer(key) {
    const def = YMConfig.layers[key];
    const layer = L.tileLayer(def.url, { maxZoom: 19, attribution: def.attribution });
    layer.createTile = (coords) => {
      const tile = document.createElement("img");
      tile.alt = "";
      const subdomain = ["a", "b", "c"][Math.abs(coords.x + coords.y) % 3];
      const url = tileTemplate(def.url, subdomain, coords.z, coords.x, coords.y);
      tile.src = url;
      fetch(url).then(r => r.ok ? r.blob() : Promise.reject()).then(blob =>
        cacheTile(key, coords.z, coords.x, coords.y, blob)
      ).catch(async () => {
        const cached = await getCachedTile(key, coords.z, coords.x, coords.y);
        if (cached) tile.src = URL.createObjectURL(cached);
      });
      tile.onerror = async () => {
        const cached = await getCachedTile(key, coords.z, coords.x, coords.y);
        if (cached) tile.src = URL.createObjectURL(cached);
      };
      return tile;
    };
    return layer;
  }

  async function cacheCurrentArea() {
    if (!state.map) return 0;
    const center = state.map.getCenter();
    const baseZoom = state.map.getZoom();
    let saved = 0;
    for (let z = Math.max(1, baseZoom - 1); z <= Math.min(18, baseZoom + 1); z++) {
      const tile = latLngToTile(center.lat, center.lng, z);
      const radius = z === baseZoom ? 2 : 1;
      for (let dx = -radius; dx <= radius; dx++) {
        for (let dy = -radius; dy <= radius; dy++) {
          const x = (tile.x + dx + (2 ** z)) % (2 ** z);
          const y = tile.y + dy;
          if (y < 0 || y >= 2 ** z) continue;
          const url = tileTemplate(YMConfig.layers[state.baseKey].url, "a", z, x, y);
          try {
            const response = await fetch(url);
            if (response.ok) {
              await cacheTile(state.baseKey, z, x, y, await response.blob());
              saved++;
            }
          } catch (_) {}
        }
      }
    }
    await putStore("state", { id: "offline-area", name: "المنطقة الحالية", lat: center.lat, lng: center.lng, zoom: baseZoom, savedAt: Date.now(), tiles: saved });
    return saved;
  }

  async function tileCount() {
    const db = await openDB();
    if (!db) return 0;
    return new Promise(resolve => {
      const req = db.transaction("tiles", "readonly").objectStore("tiles").count();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(0);
    });
  }

  function init() {
    state.map = L.map("map", { zoomControl: true, preferCanvas: true }).setView(
      [YMConfig.defaultView.lat, YMConfig.defaultView.lng],
      YMConfig.defaultView.zoom
    );
    state.baseLayer = makeTileLayer(state.baseKey).addTo(state.map);
    state.map.on("move", () => updateCoord(state.map.getCenter()));
    state.map.on("zoomend", () => updateCoord(state.map.getCenter()));
    state.map.on("click", onMapClick);
  }

  function updateCoord(ll) {
    const format = document.getElementById("coordFormat")?.value || "decimal";
    let text = `${ll.lat.toFixed(6)}, ${ll.lng.toFixed(6)}`;
    if (format === "dm") text = `${formatDM(ll.lat, "lat")} ${formatDM(ll.lng, "lng")}`;
    if (format === "dms") text = `${formatDMS(ll.lat, "lat")} ${formatDMS(ll.lng, "lng")}`;
    document.getElementById("coordDisplay").textContent = text;
  }

  function formatDM(value, axis) {
    const sign = value >= 0 ? (axis === "lat" ? "N" : "E") : (axis === "lat" ? "S" : "W");
    const absolute = Math.abs(value);
    const degrees = Math.floor(absolute);
    return `${degrees}°${((absolute - degrees) * 60).toFixed(3)}′${sign}`;
  }

  function formatDMS(value, axis) {
    const sign = value >= 0 ? (axis === "lat" ? "N" : "E") : (axis === "lat" ? "S" : "W");
    const absolute = Math.abs(value);
    const degrees = Math.floor(absolute);
    const minutesFloat = (absolute - degrees) * 60;
    const minutes = Math.floor(minutesFloat);
    const seconds = ((minutesFloat - minutes) * 60).toFixed(1);
    return `${degrees}°${minutes}′${seconds}″${sign}`;
  }

  function switchBase(key) {
    if (!state.map || !YMConfig.layers[key]) return;
    state.map.removeLayer(state.baseLayer);
    state.baseKey = key;
    state.baseLayer = makeTileLayer(key).addTo(state.map);
  }

  function locate() {
    if (!navigator.geolocation) return window.YMUI.toast("متصفحك لا يدعم تحديد الموقع");
    navigator.geolocation.getCurrentPosition(position => {
      const ll = [position.coords.latitude, position.coords.longitude];
      if (state.gpsMarker) state.map.removeLayer(state.gpsMarker);
      if (state.gpsCircle) state.map.removeLayer(state.gpsCircle);
      state.gpsCircle = L.circle(ll, { radius: position.coords.accuracy || 20, color: "#20c997", fillOpacity: .12 }).addTo(state.map);
      state.gpsMarker = L.marker(ll).addTo(state.map).bindPopup(`موقعي — الدقة ±${Math.round(position.coords.accuracy)} م`).openPopup();
      state.map.setView(ll, Math.max(state.map.getZoom(), 15));
      window.YMUI.toast(`تم تحديد الموقع بدقة ±${Math.round(position.coords.accuracy)} م`);
    }, () => window.YMUI.toast("تعذر تحديد الموقع. تحقق من إذن GPS وخدمة الموقع"), {
      enableHighAccuracy: true, timeout: 12000, maximumAge: 1000
    });
  }

  function addWaypoint(ll, name, askName = false) {
    if (askName) name = prompt("اسم نقطة الطريق", name || "نقطة طريق") || name || "نقطة طريق";
    const marker = L.marker(ll).addTo(state.map).bindPopup(escapeHtml(name));
    state.waypoints.push({ name, lat: ll.lat, lng: ll.lng, marker });
    persistState();
  }

  function toggleTrack() {
    state.trackRecording = !state.trackRecording;
    if (state.trackRecording) {
      state.track = [];
      if (state.trackLine) state.map.removeLayer(state.trackLine);
      state.trackLine = L.polyline(state.track, { color: "#20c997", weight: 5 }).addTo(state.map);
      return "started";
    }
    return "stopped";
  }

  function onMapClick(e) {
    if (state.polygonMode) {
      state.polygonPoints.push([e.latlng.lat, e.latlng.lng]);
      if (state.polygonPoints.length >= 3) {
        const area = YMCalc.polygonArea(state.polygonPoints);
        L.polygon(state.polygonPoints, { color: "#ffd166", fillOpacity: .18 })
          .addTo(state.map).bindPopup(`مساحة تقريبية: ${formatArea(area)}`);
        state.polygonMode = false;
        state.polygonPoints = [];
        document.getElementById("polygonBtn").classList.remove("active");
      }
    } else if (state.circleMode) {
      const radius = Number(prompt("نصف قطر الدائرة بالمتر", "1000")) || 1000;
      L.circle(e.latlng, { radius, color: "#60a5fa", fillOpacity: .14 })
        .addTo(state.map).bindPopup(`نصف القطر: ${YMCalc.formatDistance(radius)}`);
      state.circleMode = false;
      document.getElementById("circleBtn").classList.remove("active");
    } else if (state.trackRecording) {
      state.track.push([e.latlng.lat, e.latlng.lng]);
      state.trackLine.setLatLngs(state.track);
      persistState();
    } else if (state.measureMode) {
      state.measurePoints.push([e.latlng.lat, e.latlng.lng]);
      if (state.measureLine) state.map.removeLayer(state.measureLine);
      state.measureLine = L.polyline(state.measurePoints, { color: "#ff7a59", dashArray: "8 6", weight: 3 }).addTo(state.map);
      if (state.measurePoints.length > 1) {
        let distance = 0;
        for (let i = 1; i < state.measurePoints.length; i++) {
          distance += YMCalc.haversine(
            state.measurePoints[i - 1][0], state.measurePoints[i - 1][1],
            state.measurePoints[i][0], state.measurePoints[i][1]
          );
        }
        window.YMUI.status(`مسافة القياس: ${YMCalc.formatDistance(distance)}`);
      }
    }
  }

  function formatArea(area) {
    return area >= 1e6 ? `${(area / 1e6).toFixed(3)} km²` : `${Math.round(area)} m²`;
  }

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, char =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char])
    );
  }

  function persistState() {
    clearTimeout(persistState.timer);
    persistState.timer = setTimeout(() => {
      putStore("state", {
        id: "main",
        center: [state.map.getCenter().lat, state.map.getCenter().lng],
        zoom: state.map.getZoom(),
        waypoints: state.waypoints.map(w => ({ name: w.name, lat: w.lat, lng: w.lng })),
        track: state.track
      });
    }, 300);
  }

  async function restoreState() {
    const saved = await getStore("state", "main");
    if (!saved) return;
    if (saved.center) state.map.setView(saved.center, saved.zoom || 12);
    (saved.waypoints || []).forEach(w => addWaypoint({ lat: w.lat, lng: w.lng }, w.name));
    state.track = saved.track || [];
    if (state.track.length > 1) state.trackLine = L.polyline(state.track, { color: "#20c997", weight: 5 }).addTo(state.map);
  }

  async function goToCoordinate(text) {
    const point = YMCalc.parseCoordinate(text);
    if (!point || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return false;
    state.map.setView([point.lat, point.lng], Math.max(state.map.getZoom(), 15));
    return true;
  }

  async function searchPlace(query) {
    const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(query)}`);
    const result = await response.json();
    if (!result.length) return null;
    state.map.setView([+result[0].lat, +result[0].lon], 14);
    return result[0].display_name;
  }

  window.YMMap = {
    init, locate, switchBase, addWaypoint, toggleTrack, cacheCurrentArea, tileCount,
    persistState, restoreState, goToCoordinate, searchPlace, clearStore, getStore, putStore,
    get state() { return state; },
    fitBounds(bounds) { try { state.map.fitBounds(bounds, { maxZoom: 15, padding: [30, 30] }); } catch (_) {} },
    getCenter() { return state.map.getCenter(); },
    getZoom() { return state.map.getZoom(); }
  };
})();
