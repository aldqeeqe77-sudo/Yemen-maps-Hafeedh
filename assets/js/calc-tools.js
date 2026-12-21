(function () {
  const EARTH_RADIUS = 6371000;
  function haversine(lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180;
    const dLat = (lat2 - lat1) * r;
    const dLng = (lng2 - lng1) * r;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLng / 2) ** 2;
    return 2 * EARTH_RADIUS * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  function bearing(lat1, lng1, lat2, lng2) {
    const r = Math.PI / 180;
    const y = Math.sin((lng2 - lng1) * r) * Math.cos(lat2 * r);
    const x = Math.cos(lat1 * r) * Math.sin(lat2 * r) -
      Math.sin(lat1 * r) * Math.cos(lat2 * r) * Math.cos((lng2 - lng1) * r);
    return (Math.atan2(y, x) / r + 360) % 360;
  }
  function polygonArea(points) {
    if (points.length < 3) return 0;
    let sum = 0;
    const rad = d => d * Math.PI / 180;
    for (let i = 0; i < points.length; i++) {
      const a = points[i], b = points[(i + 1) % points.length];
      sum += (rad(b[1]) - rad(a[1])) *
        (2 + Math.sin(rad(a[0])) + Math.sin(rad(b[0])));
    }
    return Math.abs(sum * EARTH_RADIUS * EARTH_RADIUS / 2);
  }
  function formatDistance(m, unit = "m") {
    if (unit === "mi") return `${(m / 1609.344).toFixed(2)} mi`;
    if (unit === "ft") return `${(m * 3.28084).toFixed(1)} ft`;
    return m >= 1000 ? `${(m / 1000).toFixed(2)} km` : `${Math.round(m)} m`;
  }
  function parseCoordinate(text) {
    const decimal = text.match(/(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/);
    if (decimal) return { lat: +decimal[1], lng: +decimal[2] };
    const dm = text.match(/(\d+)°(\d+(?:\.\d+)?)['′]?\s*([NS])[\s,;]+(\d+)°(\d+(?:\.\d+)?)['′]?\s*([EW])/i);
    if (dm) return {
      lat: (+dm[1] + +dm[2] / 60) * (dm[3].toUpperCase() === "S" ? -1 : 1),
      lng: (+dm[4] + +dm[5] / 60) * (dm[6].toUpperCase() === "W" ? -1 : 1)
    };
    return null;
  }
  window.YMCalc = { haversine, bearing, polygonArea, formatDistance, parseCoordinate };
})();
