// An illustrative module for preliminary estimates, independent of the supplier.
export function panelSpec(watts, lengthMm, widthMm) {
  return Object.freeze({ watts, lengthMm, widthMm, kilowatts: watts / 1000,
    long: Math.max(lengthMm, widthMm) / 1000, short: Math.min(lengthMm, widthMm) / 1000,
    squareMeters: lengthMm * widthMm / 1e6 });
}
export const PANEL = panelSpec(500, 1961, 1134);
export const SYSTEM_LOSS = 0.20;
export const SELF_USE = 0.60;
export const BACKUP_EFFICIENCY = 0.90;

export const MONTHS = ['Янв', 'Фев', 'Мар', 'Апр', 'Май', 'Июн', 'Июл', 'Авг', 'Сен', 'Окт', 'Ноя', 'Дек'];
const DAYS = [31, 28.25, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MID_MONTH = [17, 46, 75, 105, 135, 162, 198, 228, 258, 288, 318, 344];
const ALBEDO = 0.20;
const radians = degrees => degrees * Math.PI / 180;
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

// Erbs et al. (1982) correlation for monthly-average daily values (Duffie & Beckman, eq. 2.12.2):
// the share of diffuse light in a month's average day, from its clearness index.
function diffuseFraction(clearness, sunset) {
  const k = clamp(clearness, 0.3, 0.8);
  return sunset <= 81.4 * Math.PI / 180
    ? 1.391 - 3.560 * k + 4.189 * k ** 2 - 2.137 * k ** 3
    : 1.311 - 3.022 * k + 3.427 * k ** 2 - 1.821 * k ** 3;
}

function tiltedIrradiation(horizontal, month, latitude, tilt, azimuth) {
  if (horizontal === 0) return 0;

  // Use a representative day for each month to estimate the beam incidence ratio.
  const day = MID_MONTH[month];
  const declination = radians(23.45) * Math.sin(2 * Math.PI * (284 + day) / 365);
  const phi = radians(latitude);
  const beta = radians(tilt);
  const gamma = radians(azimuth - 180);
  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinDecl = Math.sin(declination);
  const cosDecl = Math.cos(declination);
  const cosTilt = Math.cos(beta);
  const sinTilt = Math.sin(beta);
  const south = Math.cos(gamma);
  const west = Math.sin(gamma);
  const sunset = Math.acos(clamp(-Math.tan(phi) * Math.tan(declination), -1, 1));
  const solarConstant = 1.367 * (1 + 0.033 * Math.cos(2 * Math.PI * day / 365));
  const aboveAtmosphere = 24 / Math.PI * solarConstant
    * (cosPhi * cosDecl * Math.sin(sunset) + sunset * sinPhi * sinDecl);
  if (aboveAtmosphere < 0.001) return 0;

  let totalHorizontal = 0;
  let totalInclined = 0;
  for (let step = 0; step < 144; step += 1) {
    const hour = -Math.PI + (step + 0.5) * 2 * Math.PI / 144;
    const cosHour = Math.cos(hour);
    const zenithIncidence = sinPhi * sinDecl + cosPhi * cosDecl * cosHour;
    if (zenithIncidence <= 0) continue;
    const panelIncidence = sinDecl * (sinPhi * cosTilt - cosPhi * sinTilt * south)
      + cosDecl * cosHour * (cosPhi * cosTilt + sinPhi * sinTilt * south)
      + cosDecl * Math.sin(hour) * sinTilt * west;
    totalHorizontal += zenithIncidence;
    totalInclined += Math.max(0, panelIncidence);
  }

  const beamRatio = totalHorizontal ? Math.min(6, totalInclined / totalHorizontal) : 0;
  const diffuse = diffuseFraction(clamp(horizontal / aboveAtmosphere, 0, 1), sunset);
  const skyView = (1 + cosTilt) / 2;
  const groundView = (1 - cosTilt) / 2;

  return horizontal * ((1 - diffuse) * beamRatio + diffuse * skyView + ALBEDO * groundView);
}

export function calculateSolar(irradiation, {
  lat, tilt, azimuth, panels, panel = PANEL, tariff = null, selfUse = SELF_USE, cost = null, maintenance = 0,
  loss = SYSTEM_LOSS, maxShare = 1,
  bill = null, consumption = bill !== null && tariff !== null ? bill / tariff : null
}) {
  const power = panels * panel.kilowatts;
  const daily = irradiation.map((dailyIrradiation, index) => (
    tiltedIrradiation(dailyIrradiation, index, lat, tilt, azimuth)
      * power * (1 - loss)
  ));
  const monthly = daily.map((energy, index) => energy * DAYS[index]);
  const annual = monthly.reduce((total, energy) => total + energy, 0);

  // Cap self-consumption in each month at a share of the site's average monthly consumption:
  // the inverter and the evening hours always take some energy from the grid.
  const used = consumption !== null && tariff !== null && selfUse !== null
    ? monthly.reduce((total, energy) => total + Math.min(energy * selfUse, consumption * maxShare), 0)
    : null;
  const grossSaving = used === null ? null : used * tariff;
  const saving = grossSaving === null ? null : grossSaving - maintenance;
  const payback = cost !== null && saving > 0 ? cost / saving : null;

  return { daily, monthly, annual, power, used, grossSaving, saving, payback, panelArea: panels * panel.squareMeters };
}

export function calculateBackup({ battery, load, charge, inverter }) {
  if (battery === null || load === null) return null;

  const energy = battery * (charge / 100) * BACKUP_EFFICIENCY;
  const overloaded = inverter !== null && load > inverter;
  return { energy, hours: overloaded ? null : energy / load };
}
