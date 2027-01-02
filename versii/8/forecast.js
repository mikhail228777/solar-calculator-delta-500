import { balance } from './energy-balance.js?v=1';
import { PRICES } from './prices.js?v=2';

export const horizons = [5, 10, 15, 25];
export const assumptions = {
  growth: { label: 'Изменение тарифа, % в год', min: -100, max: 100, initial: 0 },
  wear: { label: 'Потеря мощности, % в год', min: 0, max: 100, initial: PRICES.degradation },
  service: { label: 'Обслуживание, ₽ в год', min: 0, max: 1e9, initial: 0 },
  reserve: { label: 'Доплата за резерв с монтажом, ₽', min: 0, max: 1e9, initial: null }
};

export function readForecast(params) {
  const values = {};
  for (const [key, { min, max, initial }] of Object.entries(assumptions)) {
    const raw = params.get(key)?.trim().replace(',', '.');
    const value = Number(raw);
    values[key] = raw && value >= min && value <= max ? value : initial;
  }
  return values;
}

// Nominal running cash balance. Repeat the load matching after degrading production:
// a capped month may continue to cover the same amount of demand for several years.
export function project(quote, inputs, { growth, wear, service, reserve }) {
  let gross = 0;
  return Array.from({ length: 25 }, (_, i) => {
    const year = i + 1;
    const tariff = inputs.tariff * (1 + growth / 100) ** i;
    const monthly = quote.monthly.map(kwh => kwh * (1 - wear / 100) ** i);
    const { used } = balance(monthly, inputs);
    const saving = used * tariff;
    gross += saving;
    const net = gross - quote.cost - year * service;
    return { year, tariff, saving, gross, net, backup: reserve === null ? null : net - reserve };
  });
}
