import type { Point } from "./geometry";

export const chainPitch = 9.525;
const pitchRadius = (teeth: number) => (teeth * chainPitch) / (Math.PI * 2);
const wheel = (teeth: number) => ({ teeth, radius: pitchRadius(teeth) });

export const crankSprocket = wheel(18);
export const camSprocket = wheel(36);
export const upperSprocket = wheel(26);

export type Wheel = { readonly centre: Point; readonly radius: number };
export type ChainLink = { readonly y: number; readonly z: number; readonly angle: number };

export function chainPath(first: Wheel, second: Wheel) {
  const dy = second.centre[0] - first.centre[0];
  const dz = second.centre[1] - first.centre[1];
  const distance = Math.hypot(dy, dz);
  const heading = Math.atan2(dz, dy);
  const lean = Math.acos((first.radius - second.radius) / distance);
  const span = Math.sqrt(distance ** 2 - (first.radius - second.radius) ** 2);
  const enter = heading - lean;
  const leave = heading + lean;
  const secondArc = second.radius * lean * 2;
  const firstArc = first.radius * (Math.PI * 2 - lean * 2);
  const length = span * 2 + secondArc + firstArc;

  const straight = (from: Wheel, normal: number, along: number): ChainLink => ({
    y: from.centre[0] + Math.cos(normal) * from.radius - Math.sin(normal) * along,
    z: from.centre[1] + Math.sin(normal) * from.radius + Math.cos(normal) * along,
    angle: normal,
  });
  const around = (on: Wheel, normal: number): ChainLink => straight(on, normal, 0);

  const at = (position: number): ChainLink => {
    const along = ((position % length) + length) % length;
    if (along < span) {
      return straight(first, enter, along);
    }
    if (along < span + secondArc) {
      return around(second, enter + (along - span) / second.radius);
    }
    if (along < span * 2 + secondArc) {
      return straight(second, leave, along - span - secondArc);
    }
    return around(first, leave + (along - span * 2 - secondArc) / first.radius);
  };

  return { length, at };
}
