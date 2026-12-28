// Ten rendered modules in the coordinates of media/model/house-day.webp.
// design/hero/build.py prints these numbers when the renders change.
export const layout = {
  size:[2180,992], cell:[10.367,10.988],
  places:[[30.046,8.77],[36.422,10.786],[42.936,13.004],[49.771,15.222],[56.881,17.54],
          [27.248,15.121],[33.624,17.44],[40.229,19.758],[47.11,22.077],[54.174,24.496]]
};
// The right-hand module by day, the battery cabinet by night.
export const pins = {pin:[.594,.236], battery:[.826,.565]};

export function drawArray(host) {
  const [w,h] = layout.cell;
  host.replaceChildren(...layout.places.map(([x,y],i) => {
    const module = document.createElement('i');
    module.className = 'pv-module';
    module.style.cssText = `left:${x}%;top:${y}%;width:${w}%;height:${h}%;` +
      `background-position:${i%5*25}% ${Math.floor(i/5)*100}%;--i:${i}`;
    return module;
  }));
}
