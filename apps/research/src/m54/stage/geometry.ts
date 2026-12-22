import { CylinderGeometry, ExtrudeGeometry, LatheGeometry, Path, Shape, Vector2 } from "three";
import type { BufferGeometry } from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

export type Point = readonly [y: number, z: number];

export function merge(...pieces: ReadonlyArray<BufferGeometry>): BufferGeometry {
  const flat = pieces.map((piece) => (piece.index ? piece.toNonIndexed() : piece));
  const merged = mergeGeometries(flat);
  pieces.forEach((piece) => piece.dispose());
  flat.forEach((piece) => piece.dispose());
  return merged;
}

export function arc(
  centre: Point,
  radius: number,
  from: number,
  to: number,
  steps = 20,
): ReadonlyArray<Point> {
  return Array.from({ length: steps + 1 }, (_, index) => {
    const angle = from + ((to - from) * index) / steps;
    return [centre[0] + Math.cos(angle) * radius, centre[1] + Math.sin(angle) * radius];
  });
}

function crossSection(points: ReadonlyArray<Point>): Array<Vector2> {
  return points.map(([y, z]) => new Vector2(-z, y));
}

export function alongX(
  outline: ReadonlyArray<Point>,
  length: number,
  x = 0,
  holes: ReadonlyArray<ReadonlyArray<Point>> = [],
  bevel = 0,
): BufferGeometry {
  const shape = new Shape(crossSection(outline));
  shape.holes.push(...holes.map((hole) => new Path(crossSection(hole))));
  const geometry = new ExtrudeGeometry(shape, {
    depth: length - bevel * 2,
    curveSegments: 24,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  });
  return geometry
    .translate(0, 0, bevel - length / 2)
    .rotateY(Math.PI / 2)
    .translate(x, 0, 0);
}

export function rodAlongX(radius: number, length: number, x = 0, y = 0, z = 0) {
  return new CylinderGeometry(radius, radius, length, 40).rotateZ(Math.PI / 2).translate(x, y, z);
}

export type Hole = { readonly x: number; readonly z: number; readonly radius: number };

export function plate(
  outline: Shape,
  holes: ReadonlyArray<Hole>,
  height: number,
  y: number,
  bevel = 0,
): BufferGeometry {
  const shape = outline.clone();
  shape.holes.push(
    ...holes.map(({ x, z, radius }) => new Path().absarc(x, -z, radius, 0, Math.PI * 2)),
  );
  return new ExtrudeGeometry(shape, {
    depth: height - bevel * 2,
    curveSegments: 36,
    bevelEnabled: bevel > 0,
    bevelSize: bevel,
    bevelOffset: -bevel,
    bevelThickness: bevel,
    bevelSegments: 2,
  })
    .translate(0, 0, bevel)
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0);
}

export function roundedRectangle(length: number, width: number, corner: number, x = 0, z = 0) {
  const left = x - length / 2;
  const right = x + length / 2;
  const low = -z - width / 2;
  const high = -z + width / 2;
  return new Shape()
    .moveTo(left + corner, low)
    .lineTo(right - corner, low)
    .quadraticCurveTo(right, low, right, low + corner)
    .lineTo(right, high - corner)
    .quadraticCurveTo(right, high, right - corner, high)
    .lineTo(left + corner, high)
    .quadraticCurveTo(left, high, left, high - corner)
    .lineTo(left, low + corner)
    .quadraticCurveTo(left, low, left + corner, low);
}

export function frame(
  length: number,
  width: number,
  wall: number,
  corner: number,
  height: number,
  y: number,
  x = 0,
): BufferGeometry {
  const shape = roundedRectangle(length, width, corner, x);
  const inner = roundedRectangle(
    length - wall * 2,
    width - wall * 2,
    Math.max(1, corner - wall),
    x,
  );
  shape.holes.push(new Path(inner.getPoints(8)));
  return new ExtrudeGeometry(shape, { depth: height, bevelEnabled: false, curveSegments: 12 })
    .rotateX(-Math.PI / 2)
    .translate(0, y, 0);
}

export function turned(
  profile: ReadonlyArray<readonly [radius: number, y: number]>,
  segments = 48,
) {
  return new LatheGeometry(
    profile.map(([radius, y]) => new Vector2(radius, y)),
    segments,
  );
}

export function sprocket(teeth: number, radius: number, width: number, x: number) {
  const outline = Array.from({ length: teeth * 4 }, (_, index): Point => {
    const angle = (index / (teeth * 4)) * Math.PI * 2;
    const reach = radius + (index % 4 < 2 ? 2.2 : -2.6);
    return [Math.cos(angle) * reach, Math.sin(angle) * reach];
  });
  const windows =
    radius > 34
      ? Array.from({ length: 5 }, (_, index) => {
          const angle = (index / 5) * Math.PI * 2;
          return arc(
            [Math.cos(angle) * radius * 0.6, Math.sin(angle) * radius * 0.6],
            radius * 0.17,
            0,
            Math.PI * 2,
          );
        })
      : [];
  return alongX(outline, width, x, windows);
}
