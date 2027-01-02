import { calculateSolar, calculateBackup } from './solar.js?v=4';

// Compare only array size. Both quotes use the same roof, price and consumption.
export function quote(irradiation, inputs, price, panels) {
  const cost = panels * inputs.panel.kilowatts * price;
  return { panels, cost, ...calculateSolar(irradiation, { ...inputs, panels, cost }) };
}

export function reserveEstimate(kwh, watts, targetHours) {
  if (watts <= 0) return null;
  const load = watts / 1000;
  // A full battery discharges to 10%. calculateBackup also applies inverter loss.
  const { energy, hours } = calculateBackup({ battery: kwh, charge: 90, inverter: null, load });
  const required = load * targetHours * kwh / energy;
  return { hours, required: Math.ceil(required * 10 - 1e-8) / 10, enough: hours >= targetHours };
}

// Round down to a whole minute. Never promise a full extra day at the boundary.
export function durationLabel(hours) {
  if (!Number.isFinite(hours) || hours <= 0) return '—';
  const minutes = Math.floor(hours * 60 + 1e-8);
  const days = Math.floor(minutes / 1440);
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  if (days) return days + ' сут.' + (h ? ' ' + h + ' ч' : '');
  if (!minutes) return 'меньше минуты';
  return [h && h + ' ч', m && m + ' мин'].filter(Boolean).join(' ');
}

// The chart shows the usable energy above the discharge limit, not cell voltage.
export function remainingReserve(hours, elapsed) {
  if (!(hours > 0) || !Number.isFinite(hours)) return null;
  return Math.max(0, Math.min(1, 1 - elapsed / hours));
}

// Scale one simulated generation profile before applying the monthly bill cap.
// The fallback profile uses the annual average if climate data is unavailable.
export function billOptions(sizes, unitMonthly, {tariff, price, consumption, maxShare, selfUse}) {
  return sizes.map(kw => {
    const monthly = unitMonthly.map(kwh => Math.min(kwh * kw * selfUse, consumption * maxShare) * tariff);
    return {kw, cost:kw * price, monthly, saving:monthly.reduce((sum, rub) => sum + rub, 0)};
  });
}

export function smallerOption(options, selected) {
  if (!(selected.saving > 0)) return null;
  return options.find(item => item.kw < selected.kw && item.cost < selected.cost &&
    item.saving >= .95 * selected.saving) ?? null;
}
