import { useSandboxStore } from '../store/useSandboxStore';
export function MapLegend() {
  const layers = useSandboxStore(s => s.layers);
  if (!(layers.zones || layers.frontline || layers.strongpoints || layers.arrows)) return null;
  return (
    <div className="map-legend" aria-label="地图图例">
      {layers.zones && <>
        <span className="map-legend__item">
          <i className="legend-swatch legend-swatch--ua" aria-hidden="true" />
          乌方控制
        </span>
        <span className="map-legend__item">
          <i className="legend-swatch legend-swatch--ru" aria-hidden="true" />
          俄方控制
        </span>
        <span className="map-legend__item">
          <i className="legend-swatch legend-swatch--contested" aria-hidden="true" />
          争夺区
        </span>
      </>}
      {layers.frontline && <>
        <span className="map-legend__item">
          <i className="legend-dash" aria-hidden="true" />
          接触线
        </span>
      </>}
      {layers.strongpoints && <>
        <span className="map-legend__item">
          <i className="legend-diamond legend-diamond--held" aria-hidden="true" />
          控制
        </span>
        <span className="map-legend__item">
          <i className="legend-diamond legend-diamond--besieged" aria-hidden="true" />
          被围
        </span>
        <span className="map-legend__item map-legend__item--captured">
          <i className="legend-diamond legend-diamond--captured" aria-hidden="true" />
          易手
        </span>
      </>}
      {layers.arrows && <>
        <span className="map-legend__item map-legend__item--wide">
          <i className="legend-arrow legend-arrow--ua" aria-hidden="true" />
          乌方
          <i className="legend-arrow legend-arrow--ru" aria-hidden="true" />
          俄方 箭头
        </span>
      </>}
    </div>
  );
}
