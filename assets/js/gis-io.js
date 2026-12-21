(function () {
  const imported = [];
  function escapeXml(value) {
    return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }
  function parseCoordinateList(text) {
    return String(text || "").trim().split(/\s+/).map(token => {
      const coords = token.split(",");
      return coords.length >= 2 ? [+coords[1], +coords[0]] : null;
    }).filter(Boolean);
  }
  function parseKML(text, name) {
    const doc = new DOMParser().parseFromString(text, "text/xml");
    const customUrl = doc.querySelector("customMapSource url")?.textContent.trim();
    if (customUrl) {
      const customName = doc.querySelector("customMapSource name")?.textContent.trim() || name;
      const layer = L.tileLayer(customUrl.replace("{$z}", "{z}").replace("{$x}", "{x}").replace("{$y}", "{y}"), { maxZoom: 19 }).addTo(YMMap.state.map);
      imported.push({ name: customName, type: "AQX/XML", group: layer, visible: true });
      renderImportList();
      return;
    }
    const group = L.featureGroup();
    [...doc.querySelectorAll("Placemark")].forEach(place => {
      const title = place.querySelector("name")?.textContent || "معلم";
      place.querySelectorAll("Point").forEach(point => {
        const coords = parseCoordinateList(point.querySelector("coordinates")?.textContent);
        if (coords[0]) L.marker(coords[0]).bindPopup(escapeXml(title)).addTo(group);
      });
      place.querySelectorAll("LineString").forEach(line => {
        const coords = parseCoordinateList(line.querySelector("coordinates")?.textContent);
        if (coords.length > 1) L.polyline(coords, { color: "#4e88ff" }).bindPopup(escapeXml(title)).addTo(group);
      });
      place.querySelectorAll("Polygon").forEach(polygon => {
        const outer = polygon.querySelector("outerBoundaryIs coordinates")?.textContent ||
          polygon.querySelector("coordinates")?.textContent;
        const coords = parseCoordinateList(outer);
        if (coords.length > 2) L.polygon(coords, { color: "#20c997", fillOpacity: .18 }).bindPopup(escapeXml(title)).addTo(group);
      });
    });
    group.addTo(YMMap.state.map);
    imported.push({ name, type: "KML", group, visible: true });
    try { YMMap.fitBounds(group.getBounds()); } catch (_) {}
  }
  function parseGPX(text, name) {
    const doc = new DOMParser().parseFromString(text, "text/xml");
    const group = L.featureGroup();
    [...doc.querySelectorAll("wpt")].forEach(point => {
      const ll = [+point.getAttribute("lat"), +point.getAttribute("lon")];
      L.marker(ll).bindPopup(escapeXml(point.querySelector("name")?.textContent || "نقطة")).addTo(group);
    });
    [...doc.querySelectorAll("trk")].forEach(track => {
      const coords = [...track.querySelectorAll("trkpt")].map(point =>
        [+point.getAttribute("lat"), +point.getAttribute("lon")]
      );
      if (coords.length > 1) L.polyline(coords, { color: "#20c997" }).addTo(group);
    });
    group.addTo(YMMap.state.map);
    imported.push({ name, type: "GPX", group, visible: true });
    try { YMMap.fitBounds(group.getBounds()); } catch (_) {}
  }
  function parseGeoJSON(data, name) {
    const group = L.featureGroup();
    L.geoJSON(data, {
      pointToLayer: (feature, ll) => L.marker(ll),
      onEachFeature: (feature, layer) => layer.bindPopup(
        escapeXml(feature.properties?.name || feature.properties?.title || name)
      )
    }).addTo(group);
    group.addTo(YMMap.state.map);
    imported.push({ name, type: "GeoJSON", group, visible: true });
    try { YMMap.fitBounds(group.getBounds()); } catch (_) {}
  }
  function parseCSV(text, name) {
    const lines = text.split(/\r?\n/).filter(Boolean);
    const group = L.featureGroup();
    for (let i = 1; i < lines.length; i++) {
      const cells = lines[i].split(",").map(cell => cell.trim().replace(/^"|"$/g, ""));
      const latIndex = cells.findIndex((cell, index) =>
        index > 0 && /^-?\d+(?:\.\d+)?$/.test(cell) && Math.abs(+cell) <= 90
      );
      if (latIndex < 0) continue;
      const lat = +cells[latIndex];
      const lng = +cells[latIndex + 1];
      if (!Number.isNaN(lat) && !Number.isNaN(lng) && Math.abs(lng) <= 180) {
        L.marker([lat, lng]).bindPopup(escapeXml(cells[0] || name)).addTo(group);
      }
    }
    group.addTo(YMMap.state.map);
    imported.push({ name, type: "CSV", group, visible: true });
    try { YMMap.fitBounds(group.getBounds()); } catch (_) {}
  }
  async function importFiles(files) {
    for (const file of files) {
      const name = file.name.toLower();
      try {
        if (name.endsWith(".kmz") || name.endsWith(".zip")) {
          const zip = await JSZip.loadAsync(file);
          const kmlName = Object.keys(zip.files).find(path => path.toLowerCase().endsWith(".kml"));
          if (kmlName) parseKML(await zip.files[kmlName].async("text"), file.name);
        } else if (name.endsWith(".gpx")) {
          parseGPX(await file.text(), file.name);
        } else if (name.endsWith(".geojson") || name.endsWith(".json")) {
          parseGeoJSON(JSON.parse(await file.text()), file.name);
        } else if (name.endsWith(".csv")) {
          parseCSV(await file.text(), file.name);
        } else {
          parseKML(await file.text(), file.name);
        }
      } catch (_) {
        window.YMUI.toast(`تعذر قراءة ${file.name}`);
      }
    }
    renderImportList();
  }
  function parseRaw(text) {
    try {
      if (text.trim().startsWith("{") || text.trim().startsWith("[")) {
        parseGeoJSON(JSON.parse(text), "بيانات ملصقة");
      } else {
        parseKML(text, "KML ملصق");
      }
      renderImportList();
      return true;
    } catch (_) {
      return false;
    }
  }
  function exportGeoJSON() {
    const features = YMMap.state.waypoints.map(w => ({
      type: "Feature",
      properties: { name: w.name },
      geometry: { type: "Point", coordinates: [w.lng, w.lat] }
    }));
    if (YMMap.state.track.length > 1) features.push({
      type: "Feature",
      properties: { name: "مسار" },
      geometry: { type: "LineString", coordinates: YMMap.state.track.map(p => [p[1], p[0]]) }
    });
    return { type: "FeatureCollection", features };
  }
  function exportKML() {
    let text = '<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>';
    YMMap.state.waypoints.forEach(w => {
      text += `<Placemark><name>${escapeXml(w.name)}</name><Point><coordinates>${w.lng},${w.lat},0</coordinates></Point></Placemark>`;
    });
    if (YMMap.state.track.length > 1) {
      text += `<Placemark><name>مسار مسجل</name><LineString><coordinates>${YMMap.state.track.map(p => `${p[1]},${p[0]},0`).join(" ")}</coordinates></LineString></Placemark>`;
    }
    return text + "</Document></kml>";
  }
  function exportGPX() {
    let text = '<?xml version="1.0" encoding="UTF-8"?><gpx version="1.1" creator="YEMEN MAPS HAFEEDH">';
    YMMap.state.waypoints.forEach(w =>
      text += `<wpt lat="${w.lat}" lon="${w.lng}"><name>${escapeXml(w.name)}</name></wpt>`
    );
    if (YMMap.state.track.length > 1) {
      text += `<trk><trkseg>${YMMap.state.track.map(p => `<trkpt lat="${p[0]}" lon="${p[1]}"/>`).join("")}</trkseg></trk>`;
    }
    return text + "</gpx>";
  }
  function exportCSV() {
    let text = "name,latitude,longitude\n";
    YMMap.state.waypoints.forEach(w => text += `"${w.name.replace(/"/g, '""')}",${w.lat},${w.lng}\n`);
    return text;
  }
  function download(name, content, type) {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const link = document.createElement("a");
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function renderImportList() {
    const container = document.getElementById("importList");
    container.innerHTML = imported.length ? imported.map((item, index) =>
      `<div class="item"><div><strong>${escapeXml(item.name)}</strong><small>${item.type}</small></div>` +
      `<div><button class="mini" data-import-toggle="${index}">${item.visible ? "إخفاء" : "إظهار"}</button>` +
      `<button class="mini" data-import-remove="${index}">حذف</button></div></div>`
    ).join("") : '<small style="color:var(--muted)">لا توجد طبقات مستوردة</small>';
  }
  window.YMGisIO = {
    imported, importFiles, parseRaw, exportGeoJSON, exportKML, exportGPX, exportCSV, download, renderImportList
  };
})();
