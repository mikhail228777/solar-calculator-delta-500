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
