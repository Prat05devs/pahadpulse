/**
 * Writes the highway lines the website's Roads map draws:
 *
 *   cd backend && npx tsx scripts/build-highway-lines.ts
 *
 * Reads the same OSM ways as the `openstreetmap-roads` connector, with geometry, and writes
 * one simplified line per National and State Highway to `web/public/data/`, plus the state's
 * outline, which the map uses to fade everything outside Uttarakhand. A static file
 * rather than a table: highways are re-tagged a few times a year, this runs by hand like the
 * rest of the OSM refresh, and the lines are only ever drawn, never queried. Needs no database.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';

import { BOUNDARY_SIMPLIFY_TOLERANCE_DEGREES, OVERPASS } from '../src/config/constants.js';
import {
  parseRoadRefs,
  sortRoadRefs,
  type RoadRef,
} from '../src/services/ingestion/connectors/osm-roads.parser.js';
import { fetchText } from '../src/utils/http.js';
import createLogger from '../src/utils/logger.js';

const logger = createLogger('@build-highway-lines');

const OUTPUT = resolve(import.meta.dirname, '../../web/public/data/uttarakhand-highways.json');

/** About 20 m: under two pixels at the map's closest zoom, and a third of the raw points. */
const HIGHWAY_TOLERANCE_DEGREES = 0.0002;
/** Fewer than this means a truncated extract, which must not replace a good file. */
const MIN_HIGHWAYS = 40;

type Point = [number, number];
type Line = Point[];

type OverpassGeometry = ({ lat: number; lon: number } | null)[];

interface OverpassElement {
  type: string;
  tags?: { ref?: string };
  geometry?: OverpassGeometry;
  members?: { type: string; role: string; geometry?: OverpassGeometry }[];
}

const toLine = (geometry: OverpassGeometry = []): Line =>
  geometry.flatMap((point): Line => (point === null ? [] : [[point.lon, point.lat]]));

/** Joins a highway's ways end to end, wherever exactly two of them meet. */
function joinLines(ways: readonly Line[]): Line[] {
  const key = (point: Point | undefined) => String(point);
  let lines = [...ways];
  for (;;) {
    const ends = new Map<string, Line[]>();
    for (const line of lines) {
      for (const end of [key(line[0]), key(line.at(-1))]) {
        ends.set(end, [...(ends.get(end) ?? []), line]);
      }
    }
    const meeting = [...ends].find(([, at]) => at.length === 2 && at[0] !== at[1]);
    if (meeting === undefined) return lines;

    const [at, [first, second]] = meeting as [string, [Line, Line]];
    const before = key(first[0]) === at ? [...first].reverse() : first;
    const after = key(second[0]) === at ? second : [...second].reverse();
    lines = lines.filter((line) => line !== first && line !== second);
    lines.push([...before, ...after.slice(1)]);
  }
}

/** Douglas–Peucker. Ends are kept exactly, so joined highways still meet. */
function simplify(line: Line, tolerance: number): Line {
  const start = line[0];
  const end = line.at(-1);
  if (line.length < 3 || start === undefined || end === undefined) return line;

  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const lengthSquared = dx * dx + dy * dy;
  let farthest = 0;
  let farthestDistance = 0;
  line.forEach(([x, y], index) => {
    const along =
      lengthSquared === 0 ? 0 : ((x - start[0]) * dx + (y - start[1]) * dy) / lengthSquared;
    const t = Math.min(1, Math.max(0, along));
    const distance = Math.hypot(x - start[0] - t * dx, y - start[1] - t * dy);
    if (distance > farthestDistance) {
      farthest = index;
      farthestDistance = distance;
    }
  });
  if (farthestDistance <= tolerance) return [start, end];
  return [
    ...simplify(line.slice(0, farthest + 1), tolerance).slice(0, -1),
    ...simplify(line.slice(farthest), tolerance),
  ];
}

const round = (value: number) => Number(value.toFixed(4));

/** A busy mirror answers 200 with an HTML page, so the parse decides whether it worked. */
async function fetchElements(): Promise<OverpassElement[]> {
  const query = [
    '[out:json][timeout:200];',
    `area(${3600000000 + OVERPASS.STATE_RELATION_ID})->.uk;`,
    'way["highway"~"^(motorway|trunk|primary|secondary)$"]["ref"](area.uk);',
    'out tags geom;',
    `relation(${OVERPASS.STATE_RELATION_ID});`,
    'out geom;',
  ].join('\n');

  for (const mirror of OVERPASS.MIRRORS) {
    const body = await fetchText(`${mirror}?data=${encodeURIComponent(query)}`, {
      timeoutMs: OVERPASS.FETCH_TIMEOUT_MS,
      retries: OVERPASS.FETCH_RETRIES,
      headers: { 'User-Agent': OVERPASS.USER_AGENT },
    });
    if (body.isErr()) continue;
    try {
      const parsed = JSON.parse(body.value) as { elements?: OverpassElement[] };
      if (Array.isArray(parsed.elements)) return parsed.elements;
    } catch {
      logger.warn('mirror answered without usable JSON (probably busy)', { mirror });
    }
  }
  return [];
}

const elements = await fetchElements();
const highways = new Map<string, { road: RoadRef; lines: Line[] }>();
for (const way of elements.filter((element) => element.type === 'way')) {
  const line = toLine(way.geometry);
  if (line.length < 2) continue;
  for (const road of parseRoadRefs(way.tags?.ref ?? '')) {
    const highway = highways.get(road.ref) ?? { road, lines: [] };
    highway.lines.push(line);
    highways.set(road.ref, highway);
  }
}

const borderWays = (elements.find((element) => element.type === 'relation')?.members ?? [])
  .filter((member) => member.type === 'way' && member.role === 'outer')
  .map((member) => toLine(member.geometry));
// The longest closed ring is the state; any other is a stray exclave or an unclosed edit.
const outline = joinLines(borderWays)
  .filter((ring) => String(ring[0]) === String(ring.at(-1)))
  .sort((a, b) => b.length - a.length)[0];

if (highways.size < MIN_HIGHWAYS || outline === undefined) {
  logger.error('incomplete extract; the existing file is unchanged', {
    highways: highways.size,
    outline: outline !== undefined,
  });
  process.exitCode = 1;
} else {
  const rounded = (line: Line, tolerance: number) =>
    simplify(line, tolerance).map(([lng, lat]) => [round(lng), round(lat)]);
  const features = sortRoadRefs([...highways.values()].map(({ road }) => road)).map((road) => ({
    type: 'Feature',
    properties: { ref: road.ref, network: road.network },
    geometry: {
      type: 'MultiLineString',
      coordinates: joinLines(highways.get(road.ref)?.lines ?? []).map((line) =>
        rounded(line, HIGHWAY_TOLERANCE_DEGREES),
      ),
    },
  }));
  const file = {
    highways: { type: 'FeatureCollection', features },
    outline: rounded(outline, BOUNDARY_SIMPLIFY_TOLERANCE_DEGREES),
  };
  await mkdir(dirname(OUTPUT), { recursive: true });
  await writeFile(OUTPUT, `${JSON.stringify(file)}\n`);
  logger.info('highway lines written', { highways: features.length, output: OUTPUT });
}
