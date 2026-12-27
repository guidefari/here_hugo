import { Mesh, Plane, Raycaster, Vector3 } from "three";
import type { BufferGeometry, MeshStandardMaterial, Object3D } from "three";
import { describe, expect, test } from "vitest";
import { VariantId } from "../engine";
import { parts } from "../parts";
import { createEngineModel } from "./engine-model";

function isAssemblyMesh(object: Object3D): object is Mesh<BufferGeometry, MeshStandardMaterial> {
  return object.type === "Mesh" || object.type === "InstancedMesh";
}

describe("complete engine geometry", () => {
  test("keeps the sump ribs joined to the curved casting", () => {
    const model = createEngineModel("B22", new Plane());
    try {
      const casting = model.root.getObjectByName("Oil pan casting");
      const ribs = model.root.getObjectByName("Oil pan cast side ribs");
      if (!casting || !ribs) {
        throw new Error("Missing identifiable sump casting or ribs");
      }
      model.root.updateMatrixWorld(true);
      for (const x of [112, 152, 192, 232]) {
        for (const side of [-1, 1]) {
          const ray = new Raycaster(new Vector3(x, -140, side * 200), new Vector3(0, 0, -side));
          const surface = ray.intersectObject(casting, false)[0];
          const ridge = ray.intersectObject(ribs, false)[0];
          if (!surface || !ridge) {
            throw new Error("Sump rib does not cover the casting surface");
          }
          expect(surface.distance - ridge.distance).toBeGreaterThan(0);
          expect(surface.distance - ridge.distance).toBeLessThan(8);
        }
      }
    } finally {
      model.dispose();
    }
  });

  test("shows the gasket on the head while lifting the cover and coils clear", () => {
    const model = createEngineModel("B22", new Plane());
    try {
      const gasket = model.root.getObjectByName("Tappet-cover gasket set");
      const outer = model.root.getObjectByName(
        "Outer tappet-cover gasket, seated on the cylinder head",
      );
      const coils = model.root.getObjectByName("Ignition coil packs above the plug wells");
      const plugs = model.root.getObjectByName("Spark plugs, seated in the cylinder head");
      if (!gasket || !outer || !coils || !plugs) {
        throw new Error("Missing service-identifiable components");
      }
      expect(gasket.children.map((child) => child.name)).toEqual([
        "Outer tappet-cover gasket, seated on the cylinder head",
        "Plug-well seal strip: cylinders 1 to 3",
        "Plug-well seal strip: cylinders 4 to 6",
      ]);
      model.explode(0, "CoverGasket");
      model.root.updateMatrixWorld(true);
      expect(gasket.getWorldPosition(new Vector3()).y).toBe(0);
      expect(gasket.parent?.position.y).toBe(115);
      expect(coils.getWorldPosition(new Vector3()).y).toBe(175);
      expect(plugs.getWorldPosition(new Vector3()).y).toBe(0);
      expect(model.owners.get(outer)?.material.color.getHexString()).toBe("e8703a");
      model.explode(0, "Assembled");
      model.root.updateMatrixWorld(true);
      expect(gasket.parent?.position.y).toBe(0);
      expect(coils.getWorldPosition(new Vector3()).y).toBe(0);
      expect(model.owners.get(outer)?.material.color.getHexString()).toBe("1b1e21");
    } finally {
      model.dispose();
    }
  });

  test("keeps ignition wiring on the exhaust side and the fuel rail on the intake side", () => {
    const model = createEngineModel("B22", new Plane());
    try {
      const loom = model.root.getObjectByName("Ignition wiring loom, exhaust side");
      const rail = model.root.getObjectByName("Fuel rail and injectors, intake side");
      const coils = model.root.getObjectByName("Ignition coil packs above the plug wells");
      if (!loom || !rail || !coils || !isAssemblyMesh(loom) || !isAssemblyMesh(rail)) {
        throw new Error("Missing identifiable ignition or fuel hardware");
      }
      loom.geometry.computeBoundingBox();
      rail.geometry.computeBoundingBox();
      expect(loom.geometry.boundingBox?.max.z).toBeLessThan(0);
      expect(rail.geometry.boundingBox?.min.z).toBeGreaterThan(0);
      model.explode(0, "Coils");
      model.root.updateMatrixWorld(true);
      expect(loom.getWorldPosition(new Vector3()).y).toBe(0);
      expect(coils.getWorldPosition(new Vector3()).y).toBe(175);
    } finally {
      model.dispose();
    }
  });

  test.each(VariantId.literals)(
    "%s retains finite, pickable parts through motion and explosion",
    (variant) => {
      const model = createEngineModel(variant, new Plane(new Vector3(0, 0, -1), 0));
      try {
        expect(new Set([...model.owners.values()].map((owner) => owner.part))).toEqual(
          new Set(parts.map((part) => part.id)),
        );
        for (const object of model.owners.keys()) {
          expect(object).toBeInstanceOf(Mesh);
          if (!isAssemblyMesh(object)) {
            throw new Error("Unpickable engine geometry");
          }
          const position = object.geometry.getAttribute("position");
          expect(position.count).toBeGreaterThan(0);
          expect([...position.array].every(Number.isFinite)).toBe(true);
          object.geometry.computeBoundingSphere();
          expect(Number.isFinite(object.geometry.boundingSphere?.radius)).toBe(true);
        }
        for (const angle of [0, 90, 180, 360, 540, 720]) {
          model.turn(angle);
          model.explode(angle / 720);
          model.root.updateMatrixWorld(true);
          for (const object of model.owners.keys()) {
            expect(object.matrixWorld.elements.every(Number.isFinite)).toBe(true);
          }
        }
        model.cutaway(true);
        model.prominence(() => "Solid");
        for (const { material } of model.owners.values()) {
          expect(material.opacity).toBe(1);
        }
      } finally {
        model.dispose();
      }
    },
  );

  test("the E46 sump's deepest floor is behind the engine centre", () => {
    const model = createEngineModel("B22", new Plane());
    try {
      const deepX: Array<number> = [];
      for (const [object, owner] of model.owners) {
        if (owner.part !== "oil-pan" || !isAssemblyMesh(object)) {
          continue;
        }
        const position = object.geometry.getAttribute("position");
        for (let index = 0; index < position.count; index++) {
          if (position.getY(index) < -175) {
            deepX.push(position.getX(index));
          }
        }
      }
      expect(deepX.length).toBeGreaterThan(0);
      expect(Math.min(...deepX)).toBeGreaterThan(0);
    } finally {
      model.dispose();
    }
  });

  test("separates the oil filter housing above the alternator on the front intake side", () => {
    const model = createEngineModel("B22", new Plane());
    try {
      const ofhCap = model.root.getObjectByName("Oil filter cap (36 mm hex)");
      const alternator = model.root.getObjectByName("Alternator, below oil filter housing");
      const disa = model.root.getObjectByName("DISA resonance valve, intake plenum side");
      const dipstick = model.root.getObjectByName("Oil dipstick pull handle, intake side");
      if (
        !ofhCap ||
        !alternator ||
        !disa ||
        !dipstick ||
        !isAssemblyMesh(ofhCap) ||
        !isAssemblyMesh(alternator) ||
        !isAssemblyMesh(disa) ||
        !isAssemblyMesh(dipstick)
      ) {
        throw new Error("Missing identifiable whole-engine landmarks");
      }
      ofhCap.geometry.computeBoundingBox();
      alternator.geometry.computeBoundingBox();
      disa.geometry.computeBoundingBox();
      dipstick.geometry.computeBoundingBox();
      expect(ofhCap.geometry.boundingBox?.min.z).toBeGreaterThan(0);
      expect(ofhCap.geometry.boundingBox?.max.x).toBeLessThan(-200);
      expect(ofhCap.geometry.boundingBox?.min.y).toBeGreaterThan(
        alternator.geometry.boundingBox?.max.y ?? Infinity,
      );
      expect(disa.geometry.boundingBox?.min.z).toBeGreaterThan(200);
      expect(dipstick.geometry.boundingBox?.min.z).toBeGreaterThan(200);
    } finally {
      model.dispose();
    }
  });
});
