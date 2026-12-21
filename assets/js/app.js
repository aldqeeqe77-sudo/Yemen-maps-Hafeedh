(function () {
  function bind() {
    document.querySelectorAll("[data-close]").forEach(button => {
      button.addEventListener("click", () => YMUI.closePanel(button.dataset.close));
    });
    const panelActions = {
      importBtn: "importPanel",
      offlineBtn: "offlinePanel",
      coordBtn: "coordPanel",
      exportBtn: "exportPanel",
      settingsBtn: "settingsPanel"
    };
    Object.entries(panelActions).forEach(([buttonId, panelId]) => {
      document.getElementById(buttonId).addEventListener("click", () => YMUI.togglePanel(panelId));
    });
    document.getElementById("locateBtn").addEventListener("click", () => YMMap.locate());
    document.getElementById("addWaypointBtn").addEventListener("click", () =>
      YMMap.addWaypoint(YMMap.state.map.getCenter(), "نقطة طريق", true)
    );
    document.getElementById("trackBtn").addEventListener("click", event => {
      const result = YMMap.toggleTrack();
      event.currentTarget.classList.toggle("active", result === "started");
      YMUI.toast(result === "started" ? "بدأ تسجيل المسار" : "تم إيقاف تسجيل المسار");
    });
    document.getElementById("polygonBtn").addEventListener("click", event => {
      YMMap.state.polygonMode = !YMMap.state.polygonMode;
      YMMap.state.polygonPoints = [];
      event.currentTarget.classList.toggle("active", YMMap.state.polygonMode);
      YMUI.toast(YMMap.state.polygonMode ? "انقر لإضافة رؤوس المضلع" : "تم إيقاف وضع المضلع");
    });
    document.getElementById("circleBtn").addEventListener("click", event => {
      YMMap.state.circleMode = !YMMap.state.circleMode;
      event.currentTarget.classList.toggle("active", YMMap.state.circleMode);
      YMUI.toast(YMMap.state.circleMode ? "انقر لتحديد مركز الدائرة" : "تم إيقاف وضع الدائرة");
    });
    document.getElementById("measureBtn").addEventListener("click", event => {
      YMMap.state.measureMode = !YMMap.state.measureMode;
      YMMap.state.measurePoints = [];
      if (YMMap.state.measureLine) YMMap.state.map.removeLayer(YMMap.state.measureLine);
      event.currentTarget.classList.toggle("active", YMMap.state.measureMode);
      YMUI.status(YMMap.state.measureMode ? "انقر نقطتين أو أكثر للقياس" : "تم إيقاف وضع القياس");
    });

    document.querySelectorAll("[data-layer]").forEach(button => {
      button.addEventListener("click", () => {
        YMMap.switchBase(button.dataset.layer);
        document.querySelectorAll("[data-layer]").forEach(other => other.classList.remove("active"));
        button.classList.add("active");
        YMMap.persistState();
      });
    });

    document.getElementById("fileInput").addEventListener("change", event =>
      YMGisIO.importFiles([...event.target.files])
    );
    document.getElementById("parseRawBtn").addEventListener("click", () => {
      const ok = YMGisIO.parseRaw(document.getElementById("rawData").value.trim());
      YMUI.toast(ok ? "تم عرض البيانات" : "صيغة البيانات غير صالحة");
    });
    document.getElementById("cacheAreaBtn").addEventListener("click", async () => {
      const count = await YMMap.cacheCurrentArea();
      YMUI.toast(`تم حفظ ${count} بلاطة`);
      refreshOffline();
    });
    document.getElementById("clearCacheBtn").addEventListener("click", async () => {
      await YMMap.clearStore("tiles");
      YMUI.toast("تم تفريغ كاش البلاطات");
      refreshOffline();
    });
    document.getElementById("gotoCoordBtn").addEventListener("click", async () => {
      const ok = await YMMap.goToCoordinate(document.getElementById("coordInput").value.trim());
      YMUI.toast(ok ? "تم الانتقال إلى الإحداثي" : "صيغة الإحداثي غير صالحة");
    });
    document.getElementById("searchPlaceBtn").addEventListener("click", async () => {
      const query = document.getElementById("searchInput").value.trim();
      if (!query) return;
      YMUI.toast("جاري البحث...");
      try {
        const result = await YMMap.searchPlace(query);
        YMUI.toast(result || "لم يتم العثور على الموقع");
      } catch (_) {
        YMUI.toast("تعذر البحث، تحقق من الاتصال");
      }
    });
    document.getElementById("exportKmlBtn").addEventListener("click", () =>
      YMGisIO.download("map.kml", YMGisIO.exportKML(), "application/vnd.google-earth.kml+xml")
    );
    document.getElementById("exportGpxBtn").addEventListener("click", () =>
      YMGisIO.download("map.gpx", YMGisIO.exportGPX(), "application/gpx+xml")
    );
    document.getElementById("exportGeoBtn").addEventListener("click", () =>
      YMGisIO.download("map.geojson", JSON.stringify(YMGisIO.exportGeoJSON(), null, 2), "application/geo+json")
    );
    document.getElementById("exportCsvBtn").addEventListener("click", () =>
      YMGisIO.download("map.csv", YMGisIO.exportCSV(), "text/csv")
    );
    document.getElementById("themeBtn").addEventListener("click", () => {
      const current = document.documentElement.dataset.theme || "dark";
      YMUI.setTheme(current === "dark" ? "light" : "dark");
    });

    document.getElementById("coordFormat").addEventListener("change", () => YMMap.state.map && YMMap.state.map.fire("move"));
    document.addEventListener("click", event => {
      const toggle = event.target.closest("[data-import-toggle]");
      const remove = event.target.closest("[data-import-remove]");
      if (toggle) {
        const item = YMGisIO.imported[+toggle.dataset.importToggle];
        if (item.visible) YMMap.state.map.removeLayer(item.group);
        else item.group.addTo(YMMap.state.map);
        item.visible = !item.visible;
        YMGisIO.renderImportList();
      }
      if (remove) {
        const index = +remove.dataset.importRemove;
        const item = YMGisIO.imported[index];
        if (item && YMMap.state.map.hasLayer(item.group)) YMMap.state.map.removeLayer(item.group);
        YMGisIO.imported.splice(index, 1);
        YMGisIO.renderImportList();
      }
    });
  }

  async function refreshOffline() {
    const count = await YMMap.tileCount();
    document.getElementById("offlineStats").innerHTML =
      `البلاطات المحلية: <strong>${count}</strong><br>الاتصال: <strong>${navigator.onLine ? "متصل" : "بدون اتصال"}</strong>`;
  }

  async function init() {
    YMUI.initTheme();
    YMMap.init();
    bind();
    await YMMap.restoreState();
    YMGisIO.renderImportList();
    refreshOffline();
    setInterval(refreshOffline, 15000);
  }

  document.addEventListener("DOMContentLoaded", init);
})();
