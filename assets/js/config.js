window.YMConfig = {
  appName: "YEMEN MAPS HAFEEDH",
  defaultView: { lat: 15.3694, lng: 44.1910, zoom: 12 },
  dbName: "YemenMapsCivilDB",
  dbVersion: 1,
  layers: {
    osm: { name: "عادي", url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", attribution: "&copy; OpenStreetMap" },
    topo: { name: "طبوغرافي", url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png", attribution: "&copy; OpenTopoMap" },
    satellite: { name: "قمر صناعي", url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", attribution: "&copy; Esri" },
    carto: { name: "داكن", url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png", attribution: "&copy; CARTO" }
  }
};
