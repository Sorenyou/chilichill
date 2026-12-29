'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import type { Station, StationStatus } from '@chili/shared';
import { useApp } from '../store';

const MAP_W = 1000;
const MAP_H = 740;
const CHINA_BOUNDS = {
  minLng: 73.5,
  maxLng: 135.1,
  minLat: 18.0,
  maxLat: 53.6,
};

/** 常用巡演城市经纬度，用于 1 城 1 点精准定位；未收录城市自动退回省级质心或 station.x/y */
const CITY_COORDS: Record<string, readonly [number, number]> = {
  广州: [113.26, 23.13],
  深圳: [114.05, 22.54],
  南京: [118.79, 32.06],
  杭州: [120.15, 30.28],
  上海: [121.47, 31.23],
  武汉: [114.3, 30.59],
  重庆: [106.55, 29.56],
  成都: [104.07, 30.67],
  天津: [117.2, 39.08],
  北京: [116.4, 39.9],
  厦门: [118.09, 24.48],
  秦皇岛: [119.6, 39.94],
  长沙: [112.94, 28.23],
  西安: [108.94, 34.34],
  苏州: [120.58, 31.3],
  青岛: [120.38, 36.07],
  郑州: [113.62, 34.75],
  合肥: [117.23, 31.82],
  沈阳: [123.43, 41.8],
  大连: [121.61, 38.91],
  哈尔滨: [126.53, 45.8],
  昆明: [102.83, 24.88],
  福州: [119.3, 26.07],
  济南: [117.12, 36.65],
  太原: [112.55, 37.87],
  宁波: [121.55, 29.87],
  无锡: [120.31, 31.49],
  珠海: [113.58, 22.27],
  香港: [114.17, 22.32],
  澳门: [113.54, 22.2],
  台北: [121.56, 25.03],
};

type Coord = readonly [number, number];
type Ring = Coord[];
type Polygon = Ring[];
type MultiPolygon = Polygon[];
type ProjectedPoint = { x: number; y: number };

interface ChinaFeature {
  type: 'Feature';
  properties: {
    name?: string;
    adcode?: number;
    center?: Coord;
    centroid?: Coord;
  };
  geometry: {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: Polygon | MultiPolygon;
  };
}

interface ChinaGeoJson {
  type: 'FeatureCollection';
  features: ChinaFeature[];
}

interface CityGroup {
  city: string;
  provinceName: string;
  adcode?: number;
  shows: Station[];
  pos: ProjectedPoint;
}

function project([lng, lat]: Coord): ProjectedPoint {
  return {
    x: ((lng - CHINA_BOUNDS.minLng) / (CHINA_BOUNDS.maxLng - CHINA_BOUNDS.minLng)) * MAP_W,
    y: ((CHINA_BOUNDS.maxLat - lat) / (CHINA_BOUNDS.maxLat - CHINA_BOUNDS.minLat)) * MAP_H,
  };
}

function pathFromRing(ring: Ring) {
  return ring
    .filter(([, lat]) => lat >= 17.5)
    .map((coord, index) => {
      const point = project(coord);
      return `${index === 0 ? 'M' : 'L'}${point.x.toFixed(1)},${point.y.toFixed(1)}`;
    })
    .join(' ');
}

function pathFromFeature(feature: ChinaFeature) {
  const polygons: MultiPolygon = feature.geometry.type === 'Polygon'
    ? [feature.geometry.coordinates as Polygon]
    : (feature.geometry.coordinates as MultiPolygon);

  return polygons
    .map((polygon) => polygon.map(pathFromRing).filter(Boolean).join(' Z '))
    .filter(Boolean)
    .join(' Z ')
    .concat(' Z');
}

function centerFromFeature(feature: ChinaFeature): ProjectedPoint | null {
  const raw = feature.properties.center ?? feature.properties.centroid;
  if (raw) return project(raw);
  return null;
}

function normalizeProvinceName(value?: string) {
  return (value ?? '')
    .trim()
    .replace(/^(内蒙古|广西|宁夏|新疆|西藏).*$/u, '$1')
    .replace(/^(香港|澳门).*$/u, '$1')
    .replace(/(特别行政区|壮族自治区|回族自治区|维吾尔自治区|自治区|省|市)$/u, '');
}

function featureMatchesStation(feature: ChinaFeature, station: Station) {
  const adcode = feature.properties.adcode;
  if (station.provinceAdcode !== undefined && adcode === station.provinceAdcode) return true;
  return normalizeProvinceName(feature.properties.name) === normalizeProvinceName(station.provinceName);
}

function toneForProvince(provinceStations: Station[]): StationStatus | 'plain' {
  if (provinceStations.some((s) => s.status === 'live')) return 'live';
  if (provinceStations.some((s) => s.status === 'done')) return 'done';
  if (provinceStations.some((s) => s.status === 'upcoming')) return 'upcoming';
  return 'plain';
}

export function shortVenueName(venue: string) {
  return venue
    .replace('交通银行前滩31演艺中心 · 大剧场', '前滩31大剧场')
    .replace('CH8蛙厂演艺中心（大学城店）', 'CH8蛙厂·大学城')
    .replace('广州超级草莓音乐节', '超级草莓音乐节');
}

export function TourMap() {
  const { stations, selectedCity, selectedShowId, selectCityGroup } = useApp();
  const [china, setChina] = useState<ChinaGeoJson | null>(null);
  const [hoverTip, setHoverTip] = useState<{ x: number; y: number; group: CityGroup } | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch('/data/china-100000-full.json')
      .then((res) => res.json() as Promise<ChinaGeoJson>)
      .then((data) => { if (!cancelled) setChina(data); })
      .catch(() => { if (!cancelled) setChina(null); });
    return () => { cancelled = true; };
  }, []);

  const features = useMemo(
    () => china?.features.filter((f) => Boolean(f.properties.name)) ?? [],
    [china],
  );

  const sortedStations = useMemo(
    () => [...stations].sort((a, b) => a.date.localeCompare(b.date) || a.cityName.localeCompare(b.cityName)),
    [stations],
  );

  // Aggregate stations by cityName: 1 city = 1 map node (scales cleanly to N shows/city)
  const cityGroups = useMemo<CityGroup[]>(() => {
    const map = new Map<string, CityGroup>();
    for (const s of sortedStations) {
      const existing = map.get(s.cityName);
      if (existing) {
        existing.shows.push(s);
        continue;
      }
      const knownCoord = CITY_COORDS[s.cityName];
      let pos: ProjectedPoint;
      if (knownCoord) {
        pos = project(knownCoord);
      } else {
        const feat = features.find((f) => featureMatchesStation(f, s));
        const featCenter = feat ? centerFromFeature(feat) : null;
        pos = featCenter ?? { x: (s.x / 100) * MAP_W, y: (s.y / 100) * MAP_H };
      }
      // Slight visual nudge for close neighboring hubs (Tianjin/Beijing, Shenzhen/Guangzhou)
      if (s.cityName === '天津') pos = { x: pos.x + 9, y: pos.y + 6 };
      if (s.cityName === '深圳') pos = { x: pos.x + 12, y: pos.y + 8 };

      map.set(s.cityName, {
        city: s.cityName,
        provinceName: s.provinceName,
        adcode: s.provinceAdcode,
        shows: [s],
        pos,
      });
    }
    return [...map.values()];
  }, [sortedStations, features]);

  const groupByCity = useMemo(
    () => new Map(cityGroups.map((g) => [g.city, g])),
    [cityGroups],
  );

  const litProvinceCount = useMemo(() => {
    const set = new Set<string>();
    for (const s of stations) {
      set.add(String(s.provinceAdcode ?? normalizeProvinceName(s.provinceName)));
    }
    return set.size;
  }, [stations]);

  const doneCount = useMemo(
    () => stations.filter((s) => s.status === 'done' || s.status === 'live').length,
    [stations],
  );

  const routePoints = useMemo(() => (
    sortedStations
      .map((s) => groupByCity.get(s.cityName)?.pos)
      .filter((p): p is ProjectedPoint => Boolean(p))
      .map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ')
  ), [sortedStations, groupByCity]);

  const activeGroup = selectedCity ? groupByCity.get(selectedCity) ?? null : null;
  const activeShow = activeGroup && selectedShowId
    ? activeGroup.shows.find((s) => s.id === selectedShowId) ?? null
    : null;

  const tourSpanText = useMemo(() => {
    if (sortedStations.length < 2) return sortedStations[0]?.date ?? '';
    const first = sortedStations[0];
    const last = sortedStations[sortedStations.length - 1];
    return `${first.date.slice(0, 7).replace('-', '.')} ${first.cityName}起程至 ${last.date.slice(5, 7)} 月${last.cityName}`;
  }, [sortedStations]);

  const scrollFeedOnMobile = () => {
    if (typeof window !== 'undefined' && window.innerWidth <= 980) {
      const feed = document.getElementById('diary-wall-section');
      feed?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <section className="map-col" aria-label="巡演路线图">
      <div className="console-head">
        <h2>2026 巡演路线</h2>
        <div className="meter-col">
          <div className="px-meter" role="group" aria-label="巡演场次进度">
            {sortedStations.map((s) => {
              const isOn = selectedShowId ? selectedShowId === s.id : selectedCity === s.cityName;
              return (
                <button
                  key={s.id}
                  type="button"
                  className={`${s.status} ${isOn ? 'on' : ''}`.trim()}
                  title={`${s.date} ${s.cityName} · ${s.venue}`}
                  aria-label={`${s.cityName} ${s.date}`}
                  onClick={() => {
                    if (selectedShowId === s.id) selectCityGroup(null);
                    else {
                      selectCityGroup(s.cityName, s.id);
                      scrollFeedOnMobile();
                    }
                  }}
                />
              );
            })}
          </div>
          <span className="meter-label">
            {doneCount}/{stations.length}
          </span>
        </div>
      </div>

      <div className="atlas-screen">
        <div className="atlas-canvas" ref={canvasRef}>
          <svg
            className="china-svg"
            viewBox="30 10 950 715"
            role="img"
            aria-label="中国巡演行政区划图"
          >
            <g>
              {features.map((feature, idx) => {
                const provStations = stations.filter((s) => featureMatchesStation(feature, s));
                const tone = toneForProvince(provStations);
                const isSelected = Boolean(
                  selectedCity && provStations.some((s) => s.cityName === selectedCity),
                );
                const isLit = tone !== 'plain';
                const classes = [
                  'prov',
                  isLit ? 'lit' : '',
                  tone === 'live' ? 'live' : '',
                  isSelected ? 'selected' : '',
                ].filter(Boolean).join(' ');

                return (
                  <path
                    key={feature.properties.adcode ?? feature.properties.name ?? idx}
                    className={classes}
                    d={pathFromFeature(feature)}
                    onClick={
                      isLit
                        ? () => {
                            const targetCity = provStations[0].cityName;
                            selectCityGroup(selectedCity === targetCity ? null : targetCity);
                            if (selectedCity !== targetCity) scrollFeedOnMobile();
                          }
                        : undefined
                    }
                  />
                );
              })}
            </g>

            {routePoints && <polyline className="route-path" points={routePoints} />}

            <g>
              {cityGroups.map((group) => {
                const isActive = selectedCity === group.city;
                const isMulti = group.shows.length > 1;
                const { x, y } = group.pos;
                const sz = isActive ? 22 : 19;

                return (
                  <g
                    key={group.city}
                    className={`pin-g ${isActive ? 'active' : ''}`}
                    onMouseEnter={(e) => {
                      const rect = canvasRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      setHoverTip({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                        group,
                      });
                    }}
                    onMouseMove={(e) => {
                      const rect = canvasRef.current?.getBoundingClientRect();
                      if (!rect) return;
                      setHoverTip({
                        x: e.clientX - rect.left,
                        y: e.clientY - rect.top,
                        group,
                      });
                    }}
                    onMouseLeave={() => setHoverTip(null)}
                    onClick={() => {
                      const next = isActive ? null : group.city;
                      selectCityGroup(next);
                      if (next) scrollFeedOnMobile();
                    }}
                  >
                    <circle className="pin-hit" cx={x} cy={y} r={18} />
                    {isMulti ? (
                      <>
                        <rect
                          className="stack-back"
                          x={x - sz / 2 + 3.5}
                          y={y - sz / 2 + 3.5}
                          width={sz}
                          height={sz}
                        />
                        <rect
                          className="box"
                          x={x - sz / 2}
                          y={y - sz / 2}
                          width={sz}
                          height={sz}
                        />
                        <text className="num" x={x} y={y}>
                          {group.shows.length}
                        </text>
                      </>
                    ) : (
                      <circle className="single-dot" cx={x} cy={y} r={isActive ? 8.5 : 6.5} />
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {hoverTip && (
            <div className="atlas-tip" style={{ left: hoverTip.x, top: hoverTip.y }}>
              <strong>
                {hoverTip.group.city}
                {hoverTip.group.shows.length > 1 ? `（${hoverTip.group.shows.length} 场）` : ''}
              </strong>
              {hoverTip.group.shows.map((s) => (
                <div key={s.id}>
                  {s.date.slice(5)} {shortVenueName(s.venue)}
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="atlas-bar">
          <div className="legend-group">
            <span className="leg">
              <i className="sq" style={{ background: 'var(--land-lit)' }} />
              已去过
            </span>
            {stations.some((s) => s.status === 'live') && (
              <span className="leg">
                <i className="sq" style={{ background: '#F59C8C' }} />
                正在进行
              </span>
            )}
            <span className="leg">
              <i className="sq" style={{ background: 'var(--coral)' }} />
              当前选中
            </span>
            <span className="leg">
              <i className="sq" style={{ background: 'var(--land)' }} />
              未解锁
            </span>
          </div>
          <span>{litProvinceCount} 省市</span>
        </div>
      </div>

      <div className="stop-dock">
        <div className="chip-matrix">
          {cityGroups.map((group) => {
            const isOn = selectedCity === group.city;
            return (
              <button
                key={group.city}
                type="button"
                className={`st-chip ${isOn ? 'on' : ''}`}
                title={group.shows.map((s) => `${s.date} ${s.venue}`).join(' / ')}
                onClick={() => {
                  const next = isOn ? null : group.city;
                  selectCityGroup(next);
                  if (next) scrollFeedOnMobile();
                }}
              >
                {group.city}
                {group.shows.length > 1 && <span className="multi-badge">{group.shows.length}</span>}
              </button>
            );
          })}
        </div>

        <div className="ticket-strip">
          <div className="ts-text">
            {!activeGroup ? (
              <>
                <b>
                  {cityGroups.length} 城 · {stations.length} 场
                </b>
                {tourSpanText}
              </>
            ) : activeShow ? (
              <>
                <b>{activeGroup.city}</b>
                {shortVenueName(activeShow.venue)} ({activeShow.date})
              </>
            ) : (
              <>
                <b>
                  {activeGroup.city} · {activeGroup.shows.length} 场
                </b>
                {activeGroup.shows.map((s) => s.date.slice(5)).join(' / ')}
              </>
            )}
          </div>
          {activeGroup && (
            <button
              type="button"
              className="ts-reset"
              onClick={() => selectCityGroup(null)}
            >
              看全部
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
