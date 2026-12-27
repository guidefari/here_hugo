type Colour = readonly [number, number, number];

const side = 32;
const dark: Colour = [11, 10, 9];
const light: Colour = [255, 255, 255];
const comfortable = 5.5;

const luminance = (colour: Colour) => {
  const [r = 0, g = 0, b = 0] = colour.map((value) => {
    const part = value / 255;
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: Colour, b: Colour) => {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

const mix = (from: Colour, to: Colour, share: number): Colour => [
  Math.round(from[0] + (to[0] - from[0]) * share),
  Math.round(from[1] + (to[1] - from[1]) * share),
  Math.round(from[2] + (to[2] - from[2]) * share),
];

const mainColour = (pixels: Uint8ClampedArray): Colour => {
  const groups = new Map<
    number,
    { weight: number; count: number; sum: [number, number, number] }
  >();
  for (let index = 0; index < pixels.length; index += 4) {
    const [r = 0, g = 0, b = 0] = pixels.subarray(index, index + 3);
    const key = ((r >> 5) << 6) | ((g >> 5) << 3) | (b >> 5);
    const group = groups.get(key) ?? { weight: 0, count: 0, sum: [0, 0, 0] };
    group.weight += 0.25 + (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
    group.count += 1;
    group.sum[0] += r;
    group.sum[1] += g;
    group.sum[2] += b;
    groups.set(key, group);
  }
  const [top] = [...groups.values()].sort((a, b) => b.weight - a.weight);
  return top ? [top.sum[0] / top.count, top.sum[1] / top.count, top.sum[2] / top.count] : dark;
};

export function toneOf(pixels: Uint8ClampedArray) {
  const main = mainColour(pixels);
  const ink = contrast(main, light) >= contrast(main, dark) ? light : dark;
  const away = ink === light ? dark : light;
  let ground = mix(main, away, 0);
  for (let share = 0.05; contrast(ground, ink) < comfortable && share < 1; share += 0.05) {
    ground = mix(main, away, share);
  }
  return { ground, ink };
}

const css = (colour: Colour) => `rgb(${colour.join(" ")})`;

export function paintTone(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) {
    return;
  }
  const { style } = image.closest<HTMLElement>(".stand") ?? document.documentElement;
  try {
    context.drawImage(image, 0, 0, side, side);
    const { ground, ink } = toneOf(context.getImageData(0, 0, side, side).data);
    style.setProperty("--now-tone", css(ground));
    style.setProperty("--now-ink", css(ink));
  } catch {
    style.removeProperty("--now-tone");
    style.removeProperty("--now-ink");
  }
}
