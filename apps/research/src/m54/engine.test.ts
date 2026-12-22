import { describe, expect, test } from "vitest";
import {
  cylinders,
  firingAngle,
  firingOrder,
  pistonTravel,
  strokeAt,
  sweptVolume,
  valveLift,
  variantList,
  variants,
} from "./engine";

describe("M54 kinematics", () => {
  test.each(variantList)("$id geometry produces its published displacement", (variant) => {
    expect(Math.round(sweptVolume(variant))).toBe(variant.displacement);
  });

  test("fires one cylinder every 120 degrees, in BMW's order", () => {
    expect(firingOrder.map(firingAngle)).toEqual([0, 120, 240, 360, 480, 600]);
    for (const cylinder of firingOrder) {
      expect(strokeAt(cylinder, firingAngle(cylinder))).toBe("Power");
      expect(strokeAt(cylinder, firingAngle(cylinder) - 1)).toBe("Compression");
    }
  });

  test.each(variantList)("$id pistons reach both ends of the stroke", (variant) => {
    for (const cylinder of cylinders) {
      const top = firingAngle(cylinder);
      expect(pistonTravel(variant, cylinder, top)).toBeCloseTo(0);
      expect(pistonTravel(variant, cylinder, top + 180)).toBeCloseTo(variant.stroke);
    }
  });

  test("mirrored pairs 1-6, 2-5 and 3-4 move together", () => {
    for (const [front, rear] of [
      [1, 6],
      [2, 5],
      [3, 4],
    ] as const) {
      for (const crank of [0, 47, 133, 290, 611]) {
        expect(pistonTravel(variants.B22, front, crank)).toBeCloseTo(
          pistonTravel(variants.B22, rear, crank),
        );
      }
    }
  });

  test("a piston is past half way when its crank throw is at 90 degrees", () => {
    expect(pistonTravel(variants.B22, 1, 90) / variants.B22.stroke).toBeCloseTo(0.56, 2);
    expect(pistonTravel(variants.B30, 1, 90) / variants.B30.stroke).toBeCloseTo(0.585, 2);
  });

  test.each(variantList)(
    "$id valves peak at full lift and stay shut through combustion",
    (variant) => {
      for (const cylinder of cylinders) {
        const start = firingAngle(cylinder);
        for (const cam of [variant.intakeCam, variant.exhaustCam]) {
          expect(valveLift(cam, cylinder, start + cam.peak)).toBeCloseTo(cam.lift);
          expect(valveLift(cam, cylinder, start)).toBe(0);
          expect(valveLift(cam, cylinder, start + 90)).toBe(0);
        }
      }
    },
  );
});
