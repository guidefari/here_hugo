import { Group, InstancedMesh, Mesh } from "three";
import type { BufferGeometry, MeshStandardMaterial, Object3D } from "three";
import type { Variant } from "../engine";
import type { PartId } from "../parts";
import type { Finishes } from "./finishes";

export type Owner = { readonly part: PartId; readonly material: MeshStandardMaterial };

export type Assembly = {
  readonly variant: Variant;
  readonly finishes: Finishes;
  readonly group: (part: PartId) => Group;
  readonly add: (
    part: PartId,
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    parent?: Object3D,
  ) => Mesh;
  readonly addInstances: (
    part: PartId,
    geometry: BufferGeometry,
    material: MeshStandardMaterial,
    count: number,
  ) => InstancedMesh;
  readonly onTurn: (turn: (crank: number) => void) => void;
  readonly onExplode: (explode: (amount: number) => void) => void;
  readonly trackDisposal: (dispose: () => void) => void;
};

export function createAssembly(variant: Variant, finishes: Finishes) {
  const root = new Group();
  const groups = new Map<PartId, Group>();
  const owners = new Map<Object3D, Owner>();
  const disposals: Array<() => void> = [];
  const turns: Array<(crank: number) => void> = [];
  const explodes: Array<(amount: number) => void> = [];

  const group = (part: PartId) => {
    const existing = groups.get(part);
    if (existing) {
      return existing;
    }
    const created = new Group();
    groups.set(part, created);
    root.add(created);
    return created;
  };

  const assembly: Assembly = {
    variant,
    finishes,
    group,
    add: (part, geometry, material, parent = group(part)) => {
      const mesh = new Mesh(geometry, material);
      parent.add(mesh);
      owners.set(mesh, { part, material });
      disposals.push(() => geometry.dispose());
      return mesh;
    },
    addInstances: (part, geometry, material, count) => {
      const mesh = new InstancedMesh(geometry, material, count);
      group(part).add(mesh);
      owners.set(mesh, { part, material });
      disposals.push(() => {
        geometry.dispose();
        mesh.dispose();
      });
      return mesh;
    },
    onTurn: (turn) => {
      turns.push(turn);
    },
    onExplode: (explode) => {
      explodes.push(explode);
    },
    trackDisposal: (dispose) => {
      disposals.push(dispose);
    },
  };

  const dispose = () => {
    disposals.forEach((run) => run());
    root.removeFromParent();
  };

  return {
    root,
    assembly,
    owners,
    turn: (crank: number) => turns.forEach((run) => run(crank)),
    explode: (amount: number) => explodes.forEach((run) => run(amount)),
    dispose,
  };
}
