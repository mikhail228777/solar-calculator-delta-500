// Hourly snapshots of a hypothetical hybrid installation, in tenths of a kW.
// Only essential appliances stay on in island mode. No live telemetry or
// cumulative state of charge is inferred from this illustrative profile.
const pv = [0,0,0,0,0,0,2,6,13,22,32,39,43,45,41,34,25,16,8,3,0,0,0,0];
const demand = [4,4,4,4,4,5,8,18,21,12,10,11,14,16,11,9,10,17,25,28,26,19,12,6];
export function snapshot(h, isolated) {
  const load = isolated ? 4 : demand[h];
  const surplus = pv[h] - load;
  const net = isolated ? surplus : Math.max(-8, surplus);
  return {pv:pv[h], load, bat:Math.abs(net), charging:net > 0, grid:net-surplus};
}
