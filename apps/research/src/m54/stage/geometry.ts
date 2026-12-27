import {
  BufferGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Path,
  Shape,
  Vector2,
  Vector3,
} from "three";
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

export type Hole = {
  readonly x: number;
  readonly z: number;
  readonly radius: number;
};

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
  return new ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 12,
  })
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

export type Point3 = readonly [x: number, y: number, z: number];

export function superellipse(
  halfA: number,
  halfB: number,
  power: number,
  segments = 24,
): ReadonlyArray<readonly [a: number, b: number]> {
  return Array.from({ length: segments }, (_, index) => {
    const angle = (index / segments) * Math.PI * 2;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    return [
      Math.sign(c) * Math.abs(c) ** power * halfA,
      Math.sign(s) * Math.abs(s) ** power * halfB,
    ];
  });
}

export function loftRings(
  rings: ReadonlyArray<ReadonlyArray<Point3>>,
  capStart = true,
  capEnd = true,
): BufferGeometry {
  const ringCount = rings.length;
  const firstRing = rings[0];
  if (ringCount < 2 || !firstRing || firstRing.length < 3) {
    return new BufferGeometry();
  }
  const segs = firstRing.length;
  const positions: Array<number> = [];
  const uvs: Array<number> = [];
  const indices: Array<number> = [];

  for (let i = 0; i < ringCount; i++) {
    const ring = rings[i];
    if (!ring) {
      continue;
    }
    const u = i / (ringCount - 1);
    for (let j = 0; j < segs; j++) {
      const point = ring[j];
      if (!point) {
        continue;
      }
      positions.push(point[0], point[1], point[2]);
      uvs.push(u, j / segs);
    }
  }

  for (let i = 0; i < ringCount - 1; i++) {
    const rowA = i * segs;
    const rowB = (i + 1) * segs;
    for (let j = 0; j < segs; j++) {
      const next = (j + 1) % segs;
      const a = rowA + j;
      const b = rowB + j;
      const c = rowA + next;
      const d = rowB + next;
      indices.push(a, c, b, b, c, d);
    }
  }

  const addCap = (ring: ReadonlyArray<Point3>, reverse: boolean) => {
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (const [x, y, z] of ring) {
      cx += x;
      cy += y;
      cz += z;
    }
    cx /= ring.length;
    cy /= ring.length;
    cz /= ring.length;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(0.5, 0.5);
    const rimStart = positions.length / 3;
    for (let j = 0; j < ring.length; j++) {
      const point = ring[j];
      if (!point) {
        continue;
      }
      positions.push(point[0], point[1], point[2]);
      uvs.push(0.5, j / ring.length);
    }
    for (let j = 0; j < ring.length; j++) {
      const next = (j + 1) % ring.length;
      if (reverse) {
        indices.push(centerIdx, rimStart + next, rimStart + j);
      } else {
        indices.push(centerIdx, rimStart + j, rimStart + next);
      }
    }
  };

  if (capStart) {
    addCap(firstRing, true);
  }
  const lastRing = rings[ringCount - 1];
  if (capEnd && lastRing) {
    addCap(lastRing, false);
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function sweptOval(
  points: ReadonlyArray<readonly [y: number, z: number]>,
  x: number,
  halfWidth: (t: number) => number,
  halfDepth: (t: number) => number,
  power = 0.72,
  steps = 18,
  radialSegments = 20,
): BufferGeometry {
  const curve = new CatmullRomCurve3(points.map(([y, z]) => new Vector3(x, y, z)));
  const unit = superellipse(1, 1, power, radialSegments);
  const rings: Array<Array<Point3>> = [];

  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const center = curve.getPoint(t);
    const tangent = curve.getTangent(t).normalize();
    const normalY = tangent.z;
    const normalZ = -tangent.y;
    const w = halfWidth(t);
    const d = halfDepth(t);
    const ring: Array<Point3> = [];
    for (const [u, v] of unit) {
      ring.push([center.x + u * w, center.y + v * d * normalY, center.z + v * d * normalZ]);
    }
    rings.push(ring);
  }
  return loftRings(rings, true, true);
}
