const albums = import.meta.glob<Array<string>>("./current/angles.json", {
  eager: true,
  import: "default",
});
const angles = import.meta.env.DEV ? (albums["./current/angles.json"] ?? []) : [];

export const current = angles.map((alt, index) => {
  const id = String(index + 1).padStart(2, "0");
  const path = `/src/e46/current/${id}`;
  return { id, alt, preview: `${path}-preview.webp`, src: `${path}-display.webp` };
});
