import type { ResearchLevel } from '../../core/services/research-api';
import { RoadmapStatus } from '../../shared/models/domain.enums';
export type IslandArt = 'preparation' | 'watchtower' | 'observatory' | 'temple' | 'fortress';
export type MarkerDeadline = 'none' | 'upcoming' | 'overdue';
export type MapAppearance = 'fantasy-game' | 'anime-adventure' | 'normal';
export interface IslandGroup {
  id: string;
  title: string;
  number: number | null;
  style: IslandArt;
  levels: ResearchLevel[];
}
export interface MapPoint {
  x: number;
  y: number;
  level: ResearchLevel;
  islandId: string;
}
export interface IslandLayout extends IslandGroup {
  x: number;
  y: number;
  width: number;
  height: number;
  heading: number;
  banner: { x: number; y: number; width: number; height: number };
  tiers: number[];
  points: MapPoint[];
  reversed: boolean;
}
// Interpolated curves retain the safe outer corridors without right-angle turns.
function smoothTrail(points: { x: number; y: number }[], width: number): string {
  const route = points.filter(
    (p, i) => !i || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 1,
  );
  const coordinate = (n: number) => Math.round(n * 100) / 100;
  const control = (x: number, y: number) =>
    `${coordinate(Math.max(8, Math.min(width - 8, x)))} ${coordinate(Math.max(0, y))}`;
  let d = `M ${coordinate(route[0].x)} ${coordinate(route[0].y)}`;
  for (let i = 0; i < route.length - 1; i++) {
    const before = route[Math.max(0, i - 1)],
      start = route[i],
      end = route[i + 1],
      after = route[Math.min(route.length - 1, i + 2)];
    d += ` C ${control(start.x + (end.x - before.x) / 6, start.y + (end.y - before.y) / 6)}, ${control(end.x - (after.x - start.x) / 6, end.y - (after.y - start.y) / 6)}, ${coordinate(end.x)} ${coordinate(end.y)}`;
  }
  return d;
}
export function markerStatus(level: Pick<ResearchLevel, 'status' | 'needsRevalidation'>): string {
  return level.needsRevalidation
    ? 'Needs revalidation'
    : level.status === RoadmapStatus.Completed
      ? 'Completed'
      : level.status === RoadmapStatus.Current
        ? 'Current level'
        : 'Locked';
}
export function adventureLayout(
  groups: IslandGroup[],
  available: number,
  appearance: MapAppearance = 'fantasy-game',
) {
  const width = Math.max(240, Math.floor(Number.isFinite(available) ? available : 1000)),
    columns = width >= 1060 ? 3 : width >= 690 ? 2 : 1;
  const padding = columns === 1 ? 8 : 20,
    gap = columns === 1 ? 14 : 26,
    slot = (width - padding * 2 - gap * (columns - 1)) / columns;
  const scenes: IslandLayout[] = groups.map((group) => {
    const artWidth =
      Math.min(490, slot) * (group.levels.length <= 2 ? 0.88 : group.levels.length <= 5 ? 0.96 : 1);
    const perRow = Math.max(2, Math.floor((artWidth * 0.78) / 54)),
      rows = Math.ceil(group.levels.length / perRow);
    // Signs sit beside each landmark. Long titles grow upwards, never into marker rows.
    const rightSign = group.style === 'preparation' || group.style === 'temple';
    const anchor = {
      preparation: 0.18,
      watchtower: 0.12,
      observatory: 0.06,
      temple: 0.07,
      fortress: 0.08,
    }[group.style];
    const bannerWidth = artWidth * (rightSign ? 0.46 : 0.48);
    const bannerHeight =
      70 +
      Math.max(1, Math.ceil(group.title.length / Math.max(9, (bannerWidth * 0.76) / 7.5))) * 28;
    const heading = Math.max(14, bannerHeight - artWidth * anchor + 14);
    const banner = {
      x: rightSign ? artWidth - bannerWidth : 0,
      y: heading + artWidth * anchor - bannerHeight,
      width: bannerWidth,
      height: bannerHeight,
    };
    const tiers = Array.from(
      { length: Math.max(0, rows - 1) },
      (_, i) => heading + artWidth * 0.325 + 60 + i * 82,
    );
    const points = group.levels.map((level, i) => {
      const row = Math.floor(i / perRow),
        inRow = Math.min(perRow, group.levels.length - row * perRow),
        position = i % perRow;
      const x =
        artWidth *
        (inRow === 1
          ? 0.5
          : 0.17 + (0.66 * (row % 2 ? inRow - 1 - position : position)) / (inRow - 1));
      const y = row === 0 ? heading + artWidth * 0.43 : tiers[row - 1] + artWidth * 0.105;
      return { x, y, level, islandId: group.id };
    });
    return {
      ...group,
      x: 0,
      y: 0,
      width: artWidth,
      height: heading + (artWidth * 2) / 3 + Math.max(0, rows - 1) * 82 + 24,
      heading,
      banner,
      tiers,
      points,
      reversed: false,
    };
  });
  const defense = {
    x: 0,
    y: 0,
    width: Math.min(490, slot) * 0.98,
    height: Math.min(490, slot) * 0.98 * (2 / 3) + 36,
    style: 'defense' as const,
    reversed: false,
  };
  const destinations = [...scenes, defense];
  let y = 28;
  for (let offset = 0; offset < destinations.length; offset += columns) {
    const row = destinations.slice(offset, offset + columns),
      reverse = columns > 1 && Math.floor(offset / columns) % 2 === 1;
    row.forEach((scene, index) => {
      const col = (columns - row.length) / 2 + (reverse ? row.length - 1 - index : index);
      scene.x = padding + col * (slot + gap) + (slot - scene.width) / 2;
      scene.y = y + (columns > 1 && scene.style === 'preparation' ? 48 : 0);
      scene.reversed = reverse;
      if (scene.style !== 'defense' && reverse)
        scene.points = scene.points.map((point) => ({ ...point, x: scene.width - point.x }));
    });
    y += Math.max(...row.map((scene) => scene.height + (scene.y - y))) + gap;
  }
  const points = scenes.flatMap((scene) =>
    scene.points.map((point) => ({ ...point, x: point.x + scene.x, y: point.y + scene.y })),
  );
  const paths = points.slice(1).map((point, index) => {
    const prior = points[index],
      dx = point.x - prior.x,
      dy = point.y - prior.y;
    const curve = Math.abs(dy) > 80 ? Math.max(-60, Math.min(60, dx)) : dx >= 0 ? 20 : -20;
    const fromIsland = scenes.find((scene) => scene.id === prior.islandId)!,
      toIsland = scenes.find((scene) => scene.id === point.islandId)!;
    const crossesRow = fromIsland.id !== toIsland.id && toIsland.y > fromIsland.y + 100;
    const exitX =
      columns === 1 || fromIsland.reversed
        ? Math.max(10, fromIsland.x - 14)
        : Math.min(width - 10, fromIsland.x + fromIsland.width + 14);
    const entryX =
        columns > 1 && toIsland.reversed
          ? Math.min(width - 10, toIsland.x + toIsland.width + 14)
          : Math.max(10, toIsland.x - 14),
      bridgeY = toIsland.y - 14;
    return {
      from: prior.level.id,
      to: point.level.id,
      completed: prior.level.status === RoadmapStatus.Completed,
      d: crossesRow
        ? Math.abs(exitX - entryX) < 24
          ? `M ${prior.x} ${prior.y} C ${exitX} ${prior.y}, ${exitX} ${point.y - 96}, ${exitX} ${point.y - 48} C ${exitX} ${point.y - 24}, ${exitX} ${point.y}, ${point.x} ${point.y}`
          : smoothTrail(
              [
                prior,
                { x: exitX, y: prior.y + (bridgeY - prior.y) * 0.45 },
                { x: exitX, y: bridgeY },
                { x: entryX, y: bridgeY },
                { x: entryX, y: bridgeY + (point.y - bridgeY) * 0.65 },
                point,
              ],
              width,
            )
        : `M ${prior.x} ${prior.y} C ${prior.x + dx * 0.45 + curve} ${prior.y + dy * 0.2 - 18}, ${point.x - dx * 0.45 + curve} ${point.y - dy * 0.2 + 18}, ${point.x} ${point.y}`,
    };
  });
  const last = points.at(-1);
  // Joins the painted climbing trail at the mountain's lower-left approach.
  const trail = appearance === 'fantasy-game' ? { x: 0.22, y: 0.74 } : { x: 0.25, y: 0.75 };
  const defenseEntry = {
    x: defense.x + defense.width * (defense.reversed ? 1 - trail.x : trail.x),
    y: defense.y + defense.width * ((trail.y * 2) / 3),
  };
  const lastIsland = last && scenes.find((scene) => scene.id === last.islandId)!;
  const outside =
    lastIsland &&
    (columns === 1 || lastIsland.reversed
      ? Math.max(10, lastIsland.x - 14)
      : Math.min(width - 10, lastIsland.x + lastIsland.width + 14));
  const defensePath = !last
    ? null
    : !defense.reversed && defense.y <= lastIsland!.y + 100 && last.x > defense.x + defense.width
      ? smoothTrail(
          [
            last,
            { x: outside!, y: last.y + 32 },
            { x: outside!, y: Math.max(last.y + 64, defense.y + (defense.width * 2) / 3 + 12) },
            {
              x: defense.x + defense.width * 0.35,
              y: Math.max(last.y + 64, defense.y + (defense.width * 2) / 3 + 12),
            },
            { x: Math.max(8, defense.x - 8), y: defenseEntry.y + 32 },
            defenseEntry,
          ],
          width,
        )
      : defense.y > lastIsland!.y + 100
        ? smoothTrail(
            [
              last,
              { x: outside!, y: last.y + 32 },
              { x: outside!, y: defense.y - 38 },
              { x: (outside! + defense.x) / 2, y: defense.y - 14 },
              { x: Math.max(8, defense.x - 6), y: defense.y + defense.width * 0.32 },
              defenseEntry,
            ],
            width,
          )
        : `M ${last.x} ${last.y} C ${last.x + (defenseEntry.x - last.x) * 0.45} ${last.y - 12}, ${defenseEntry.x - (defenseEntry.x - last.x) * 0.35} ${defenseEntry.y + 12}, ${defenseEntry.x} ${defenseEntry.y}`;
  return {
    width,
    height: Math.max(260, y + 12),
    columns,
    scenes,
    points,
    paths,
    defense,
    defensePath,
  };
}
