'use client';

import React, { useEffect, useRef, useState } from 'react';
import type { ExpressionSpecification, RasterDEMSourceSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { maplibregl } from '@/lib/maplibre';
import {
  BASEMAP_STYLE,
  ROAD_CASING,
  ROAD_COLORS,
  TERRAIN_MAX_ZOOM,
  TERRAIN_TILES,
  TERRAIN_TILE_SIZE,
  UTTARAKHAND_BOUNDS,
} from '@/features/map/constants';
import type { DistrictCollection } from '@/features/map/schemas';
import type { HighwayLines } from '../schemas';
import { fetchHighwayLines } from '../services';

/**
 * The highway network in 3D.
 *
 * Draws our own line per highway rather than picking them out of the basemap: the basemap only
 * carries a road's number from about zoom 8 (NH) or much closer (SH), so at state scale most
 * of the network was missing.
 */

type Bounds = [number, number, number, number];

/** The lines are simplified to about 20 m, which starts to show beyond this. */
const MAX_ZOOM = 13;
const PITCH = 52;
/** The basemap credits OpenStreetMap itself. */
const TERRAIN_CREDIT = 'Terrain: Mapzen / AWS Terrain Tiles';
const EXAGGERATION = 1.6;
/** Close enough to read a short route against the towns around it. */
const SELECTED_MAX_ZOOM = 11.5;
/** The state's own extent, tighter than the box the other maps pan within. */
const STATE_EXTENT: Bounds = [77.57, 28.72, 81.05, 31.46];

/** Valley green to rock to snow, so height reads at a glance even from straight above. */
const ELEVATION_TINT: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['elevation'],
  200,
  '#dfe9d3',
  900,
  '#b9d3ac',
  1800,
  '#8fb58d',
  2800,
  '#a9a987',
  3800,
  '#c3b7a3',
  4800,
  '#e9e7e4',
  6000,
  '#ffffff',
];

/** Basemap detail that competes with the highways. Place names, rivers and forest stay. */
const HIDDEN_BASEMAP_LAYERS = new Set([
  'transportation_name',
  'poi',
  'building',
  'aeroway',
  'aerodrome_label',
  'boundary',
]);

/** A box well beyond the map's limits, faded except where the state is cut out of it. */
const SURROUNDINGS: [number, number][] = [
  [60, 15],
  [100, 15],
  [100, 45],
  [60, 45],
  [60, 15],
];

interface HighwayMapProps {
  districts: DistrictCollection | null;
  selectedRef: string | null;
  /** Extent of the selected highway, as [west, south, east, north]. */
  selectedBounds: Bounds | null;
  /** A highway clicked on the map, or null for a click on open ground. */
  onSelect: (ref: string | null) => void;
  className?: string;
}

/**
 * The camera that fills the frame with `bounds`.
 *
 * MapLibre's own fit ignores the tilt. Tilted, the map shows less ground below its centre than
 * above it, so the bounds are centred by that ratio rather than in the middle.
 */
function frame(map: maplibregl.Map, bounds: Bounds, pitch: number, padding: number) {
  const southWest = maplibregl.MercatorCoordinate.fromLngLat([bounds[0], bounds[1]]);
  const northEast = maplibregl.MercatorCoordinate.fromLngLat([bounds[2], bounds[3]]);
  const { clientWidth, clientHeight } = map.getContainer();

  const tilt = (pitch * Math.PI) / 180;
  const half = clientHeight / 2 - padding;
  // MapLibre's default field of view puts the camera 1.5 map heights from the centre.
  const distance = clientHeight * 1.5;
  const reach = (side: 1 | -1) =>
    (half * distance) / (distance * Math.cos(tilt) + side * half * Math.sin(tilt));
  const south = reach(1);
  // The far ground is squeezed into a thin strip near the top, so only part of it is used.
  const north = pitch === 0 ? reach(-1) : reach(-1) * 0.6;

  const worldSize = Math.min(
    (clientWidth - 2 * padding) / (northEast.x - southWest.x),
    (south + north) / (southWest.y - northEast.y)
  );
  return {
    center: new maplibregl.MercatorCoordinate(
      (southWest.x + northEast.x) / 2,
      southWest.y - (southWest.y - northEast.y) * (south / (south + north))
    ).toLngLat(),
    zoom: Math.min(SELECTED_MAX_ZOOM, Math.log2(worldSize / 512)),
    pitch,
    bearing: 0,
  };
}

/** A road-sign plate that stretches around the highway's number. */
function shield(fill: string, border: string): ImageData | null {
  const canvas = document.createElement('canvas');
  canvas.width = 40;
  canvas.height = 40;
  const context = canvas.getContext('2d');
  if (context === null) return null;
  context.fillStyle = fill;
  context.strokeStyle = border;
  context.lineWidth = 3;
  context.beginPath();
  context.roundRect(2, 2, 36, 36, 9);
  context.fill();
  context.stroke();
  return context.getImageData(0, 0, 40, 40);
}

const widthByZoom = (far: number, mid: number, near: number): ExpressionSpecification => [
  'interpolate',
  ['linear'],
  ['zoom'],
  6,
  far,
  9,
  mid,
  13,
  near,
];

export function HighwayMap({
  districts,
  selectedRef,
  selectedBounds,
  onSelect,
  className = '',
}: HighwayMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const onSelectRef = useRef(onSelect);
  // The first value only: the page refreshes itself, and rebuilding the map around identical
  // borders would throw away the reader's view.
  const [borders] = useState(districts);
  const [lines, setLines] = useState<HighwayLines | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [is3d, setIs3d] = useState(true);

  useEffect(() => {
    onSelectRef.current = onSelect;
  }, [onSelect]);

  // The map sits well below the closures, which are what most readers came for. Nothing is
  // downloaded for it until it is nearly on screen.
  useEffect(() => {
    const container = containerRef.current;
    if (container === null) return undefined;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        observer.disconnect();
        fetchHighwayLines().then(setLines, () => {
          setFailed(true);
        });
      },
      { rootMargin: '300px' }
    );
    observer.observe(container);
    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    if (lines === null || containerRef.current === null) return undefined;

    let map: maplibregl.Map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: BASEMAP_STYLE,
        bounds: STATE_EXTENT,
        maxPitch: 75,
        maxZoom: MAX_ZOOM,
        maxBounds: [
          [UTTARAKHAND_BOUNDS[0] - 1.5, UTTARAKHAND_BOUNDS[1] - 1.5],
          [UTTARAKHAND_BOUNDS[2] + 1.5, UTTARAKHAND_BOUNDS[3] + 1.5],
        ],
        attributionControl: false,
        cooperativeGestures: true,
      });
    } catch {
      // WebGL unavailable: an old device or a locked-down browser.
      setFailed(true);
      return undefined;
    }
    mapRef.current = map;
    map.jumpTo(frame(map, STATE_EXTENT, PITCH, 12));
    map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
    map.addControl(
      new maplibregl.AttributionControl({ compact: true, customAttribution: TERRAIN_CREDIT })
    );

    map.on('load', () => {
      // Credits start folded behind their own button, which MapLibre opens by default.
      const credits = map.getContainer().querySelector('.maplibregl-ctrl-attrib');
      credits?.classList.remove('maplibregl-compact-show');
      credits?.removeAttribute('open');

      const insideState: ExpressionSpecification = [
        'within',
        { type: 'Polygon', coordinates: [lines.outline] },
      ];
      for (const layer of map.getStyle().layers) {
        const sourceLayer = 'source-layer' in layer ? layer['source-layer'] : undefined;
        if (sourceLayer !== undefined && HIDDEN_BASEMAP_LAYERS.has(sourceLayer)) {
          map.setLayoutProperty(layer.id, 'visibility', 'none');
        } else if (sourceLayer === 'transportation' && layer.type === 'line') {
          map.setPaintProperty(layer.id, 'line-opacity', 0.35);
        } else if (sourceLayer === 'place') {
          // Names only inside the state, and villages only close in. The state's own name is
          // the page's subject already.
          if (layer.id === 'label_village') map.setLayerZoomRange(layer.id, 11, 24);
          if (layer.id === 'label_state' || layer.id === 'label_other')
            map.setLayoutProperty(layer.id, 'visibility', 'none');
          else {
            const filter = map.getFilter(layer.id) as ExpressionSpecification | undefined;
            map.setFilter(
              layer.id,
              filter === undefined ? insideState : ['all', filter, insideState]
            );
          }
        }
      }
      const layers = map.getStyle().layers;
      const firstRoad = layers.find(
        (layer) => 'source-layer' in layer && layer['source-layer'] === 'transportation'
      )?.id;
      const firstLabel = layers.find((layer) => layer.type === 'symbol')?.id;

      const dem: RasterDEMSourceSpecification = {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES],
        tileSize: TERRAIN_TILE_SIZE,
        encoding: 'terrarium',
        maxzoom: TERRAIN_MAX_ZOOM,
      };
      map.addSource('terrain', dem);
      // Its own source: MapLibre wants relief shading and the 3D mesh at different resolutions.
      map.addSource('relief', dem);
      map.addLayer(
        {
          id: 'elevation-tint',
          type: 'color-relief',
          source: 'relief',
          paint: { 'color-relief-color': ELEVATION_TINT, 'color-relief-opacity': 0.85 },
        },
        firstRoad
      );
      map.addLayer(
        {
          id: 'hillshade',
          type: 'hillshade',
          source: 'relief',
          paint: { 'hillshade-exaggeration': 0.32, 'hillshade-shadow-color': '#4a5a5e' },
        },
        firstRoad
      );

      map.addSource('outside', {
        type: 'geojson',
        data: { type: 'Polygon', coordinates: [SURROUNDINGS, lines.outline] },
      });
      map.addLayer(
        {
          id: 'outside',
          type: 'fill',
          source: 'outside',
          paint: { 'fill-color': '#f4f6f5', 'fill-opacity': 0.78, 'fill-antialias': false },
        },
        firstLabel
      );
      if (borders !== null) {
        map.addSource('districts', { type: 'geojson', data: borders });
        map.addLayer(
          {
            id: 'district-borders',
            type: 'line',
            source: 'districts',
            paint: { 'line-color': '#0B2A26', 'line-width': 1, 'line-opacity': 0.35 },
          },
          firstLabel
        );
      }

      map.addSource('highways', { type: 'geojson', data: lines.highways });
      for (const [network, plate] of [
        ['NH', shield(ROAD_COLORS.NH, '#ffffff')],
        ['SH', shield(ROAD_COLORS.SH, ROAD_CASING)],
      ] as const) {
        if (plate === null) continue;
        map.addImage(`shield-${network}`, plate, {
          pixelRatio: 2,
          stretchX: [[14, 26]],
          stretchY: [[14, 26]],
          content: [8, 6, 32, 34],
        });
      }
      const line = { 'line-join': 'round', 'line-cap': 'round' } as const;
      map.addLayer(
        {
          id: 'highway-casing',
          type: 'line',
          source: 'highways',
          layout: line,
          paint: { 'line-color': ROAD_CASING, 'line-width': widthByZoom(3, 5.5, 11) },
        },
        firstLabel
      );
      map.addLayer(
        {
          id: 'highway-line',
          type: 'line',
          source: 'highways',
          layout: line,
          paint: { 'line-width': widthByZoom(1.8, 3.6, 8) },
        },
        firstLabel
      );
      // Invisible and wide: a mountain road two pixels across is not a tap target.
      map.addLayer({
        id: 'highway-hit',
        type: 'line',
        source: 'highways',
        paint: { 'line-color': '#000', 'line-width': 18, 'line-opacity': 0 },
      });
      map.addLayer(
        {
          id: 'highway-label',
          type: 'symbol',
          source: 'highways',
          layout: {
            'symbol-placement': 'line',
            'symbol-spacing': 220,
            'symbol-sort-key': ['match', ['get', 'network'], 'NH', 0, 1],
            'icon-image': ['concat', 'shield-', ['get', 'network']],
            'icon-text-fit': 'both',
            'icon-rotation-alignment': 'viewport',
            'icon-pitch-alignment': 'viewport',
            'text-field': ['get', 'ref'],
            'text-font': ['Noto Sans Bold'],
            'text-size': ['interpolate', ['linear'], ['zoom'], 6, 9, 10, 11.5],
            'text-rotation-alignment': 'viewport',
            'text-pitch-alignment': 'viewport',
            // Plates stay level, so a hairpin under one is no reason to drop it.
            'text-max-angle': 360,
          },
          paint: {
            'text-color': ['match', ['get', 'network'], 'NH', '#ffffff', ROAD_CASING],
          },
        },
        firstLabel
      );

      map.on('click', (event) => {
        const [hit] = map.queryRenderedFeatures(event.point, { layers: ['highway-hit'] });
        const ref: unknown = hit?.properties.ref;
        onSelectRef.current(typeof ref === 'string' ? ref : null);
      });
      map.on('mouseenter', 'highway-hit', () => {
        map.getCanvas().style.cursor = 'pointer';
      });
      map.on('mouseleave', 'highway-hit', () => {
        map.getCanvas().style.cursor = '';
      });

      map.setSky({
        'sky-color': '#a9cfe8',
        'horizon-color': '#eef5f8',
        'fog-color': '#eef3f4',
        'sky-horizon-blend': 0.6,
        'horizon-fog-blend': 0.5,
        'fog-ground-blend': 0.85,
      });
      setReady(true);
    });

    return () => {
      map.remove();
      mapRef.current = null;
      setReady(false);
    };
  }, [lines, borders]);

  useEffect(() => {
    const map = mapRef.current;
    if (map === null || !ready) return;
    map.setTerrain(is3d ? { source: 'terrain', exaggeration: EXAGGERATION } : null);
  }, [is3d, ready]);

  /**
   * The chosen highway keeps its colour and casing; the rest go pale but stay for context.
   * Pale colours, not transparency: a see-through line darkens wherever it doubles back.
   */
  useEffect(() => {
    const map = mapRef.current;
    if (map === null || !ready) return;
    const isChosen: ExpressionSpecification =
      selectedRef === null ? ['literal', true] : ['==', ['get', 'ref'], selectedRef];
    const isNational: ExpressionSpecification = ['==', ['get', 'network'], 'NH'];
    // Chosen on top, then national over state where two highways share a road.
    const order: ExpressionSpecification = [
      '+',
      ['case', isChosen, 2, 0],
      ['case', isNational, 1, 0],
    ];
    map.setLayoutProperty('highway-casing', 'line-sort-key', order);
    map.setLayoutProperty('highway-line', 'line-sort-key', order);
    map.setPaintProperty('highway-casing', 'line-opacity', ['case', isChosen, 1, 0]);
    map.setPaintProperty('highway-line', 'line-color', [
      'case',
      isChosen,
      ['case', isNational, ROAD_COLORS.NH, ROAD_COLORS.SH],
      ['case', isNational, '#A9B9DC', '#E6D9A6'],
    ]);
    map.setFilter('highway-label', isChosen);
  }, [selectedRef, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (map === null || !ready) return;
    const bounds = selectedRef === null ? STATE_EXTENT : selectedBounds;
    if (bounds === null) return;
    map.flyTo({
      ...frame(map, bounds, is3d ? PITCH : 0, selectedRef === null ? 12 : 64),
      duration: 1600,
    });
  }, [selectedRef, selectedBounds, is3d, ready]);

  if (failed) {
    return (
      <div
        className={`flex items-center justify-center rounded-2xl border border-border bg-surface p-8 text-center ${className}`}
      >
        <p className="text-sm text-muted-foreground">
          The map could not be displayed. Every highway is listed below.
        </p>
      </div>
    );
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-border bg-muted ${className}`}
    >
      <div ref={containerRef} className="h-full w-full" />
      {!ready ? (
        <p className="absolute inset-0 flex items-center justify-center bg-surface/80 text-sm text-muted-foreground">
          Loading map…
        </p>
      ) : null}
      <div
        role="group"
        aria-label="Map view"
        className="absolute left-3 top-3 flex rounded-full border border-border bg-surface/95 p-0.5 text-xs font-semibold shadow-card backdrop-blur"
      >
        {[true, false].map((value) => (
          <button
            key={String(value)}
            type="button"
            aria-pressed={is3d === value}
            onClick={() => {
              setIs3d(value);
            }}
            className={`min-h-8 rounded-full px-3.5 transition-colors ${is3d === value ? 'bg-accent text-white' : 'text-muted-foreground hover:text-text-light'}`}
          >
            {value ? '3D' : '2D'}
          </button>
        ))}
      </div>
      <ul className="pointer-events-none absolute bottom-3 left-3 space-y-1 rounded-xl border border-border bg-surface/95 px-3 py-2 text-xs shadow-card backdrop-blur">
        {(
          [
            ['NH', 'National highway'],
            ['SH', 'State highway'],
          ] as const
        ).map(([network, label]) => (
          <li key={network} className="flex items-center gap-2">
            <span
              className="h-1.5 w-6 rounded-full ring-1 ring-black/40"
              style={{ backgroundColor: ROAD_COLORS[network] }}
              aria-hidden="true"
            />
            {label}
          </li>
        ))}
      </ul>
    </div>
  );
}
