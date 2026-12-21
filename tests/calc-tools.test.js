const fs = require("fs");
const vm = require("vm");
global.window = {};
vm.runInThisContext(fs.readFileSync("./assets/js/calc-tools.js", "utf8"));

function nearly(actual, expected, epsilon = 1e-6) {
  if (Math.abs(actual - expected) > epsilon) {
    throw new Error(`Expected ${expected}, got ${actual}`);
  }
}

nearly(window.YMCalc.haversine(0, 0, 0, 1), 111319.491, 300);
nearly(window.YMCalc.bearing(0, 0, 1, 0), 0, 1);
nearly(window.YMCalc.polygonArea([[0, 0], [0, 0.001], [0.001, 0.001], [0.001, 0]]) > 0, true, 0);

const decimal = window.YMCalc.parseCoordinate("15.3694, 44.1910");
if (decimal.lat !== 15.3694 || decimal.lng !== 44.1910) throw new Error("Decimal coordinate parsing failed");

const dm = window.YMCalc.parseCoordinate("15°18.505'N 45°26.051'E");
if (!dm || dm.lat < 15 || dm.lng < 45) throw new Error("DM coordinate parsing failed");

console.log("calc-tools tests passed");
