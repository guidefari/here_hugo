import { Virtualizer } from "@effect/ui";

const pageSize = 20;

export function historyPages<T>(
  parent: HTMLElement,
  rows: ReadonlyArray<T>,
  render: (item: T) => HTMLElement,
  empty: string,
  signal: AbortSignal,
) {
  parent.replaceChildren();
  if (!rows.length) {
    const message = document.createElement("p");
    message.textContent = empty;
    parent.append(message);
    return;
  }
  const pages: Array<HTMLElement> = [];
  let sizes: ReadonlyArray<number> = [];
  const mounted = new Set<number>();
  const props = () => ({ count: pages.length, sizes, itemSize: 1600, measure: false, overscan: 1 });
  let model = Virtualizer.init(props());
  let frame = 0;
  function mount(index: number) {
    const page = pages[index];
    if (!page || mounted.has(index)) {
      return;
    }
    const start = index * pageSize;
    page.style.removeProperty("height");
    page.style.removeProperty("line-height");
    page.classList.remove("compact-history");
    page.replaceChildren(...rows.slice(start, start + pageSize).map(render));
    mounted.add(index);
    resize?.observe(page);
  }
  function update() {
    frame = 0;
    const rect = parent.getBoundingClientRect();
    if (!rect.width || !resize) {
      return;
    }
    const height = window.innerHeight;
    const length = rect.height;
    const start = Math.max(0, Math.min(length - height, -rect.top));
    const options = props();
    model = Virtualizer.update(
      model,
      options,
      Virtualizer.Message.MovedViewport({
        start,
        height,
        length,
        anchor: null,
        atStart: start === 0,
        atEnd: start + height >= length,
        overflowing: length > height,
        scrolled: null,
      }),
    ).model;
    const needed = new Set(Virtualizer.plan(model, options).items);
    for (const index of mounted) {
      const page = pages[index];
      if (
        !page ||
        needed.has(index) ||
        page.contains(document.activeElement) ||
        !sizes[index] ||
        !page.hasAttribute("data-measured")
      ) {
        continue;
      }
      resize?.unobserve(page);
      const lines = Array.from(page.children, (row) =>
        Array.from(row.children, (field) => field.textContent).join(" · "),
      );
      page.style.height = `${sizes[index]}px`;
      page.style.lineHeight = `${sizes[index] / lines.length}px`;
      page.classList.add("compact-history");
      page.textContent = lines.join("\n");
      mounted.delete(index);
    }
    for (const index of needed) {
      mount(index);
    }
  }
  function schedule() {
    if (!frame && !signal.aborted) {
      frame = requestAnimationFrame(update);
    }
  }
  const resize =
    typeof ResizeObserver === "undefined"
      ? null
      : new ResizeObserver((entries) => {
          const next = [...sizes];
          for (const entry of entries) {
            const index = Number(entry.target.getAttribute("data-page"));
            if (mounted.has(index) && entry.contentRect.height > 0) {
              next[index] = entry.contentRect.height;
              entry.target.setAttribute("data-measured", "");
            }
          }
          sizes = next;
          schedule();
        });
  function append() {
    const index = pages.length;
    const page = document.createElement("section");
    page.dataset.page = String(index);
    pages.push(page);
    sizes = [...sizes, 1600];
    parent.append(page);
    mount(index);
    if (pages.length * pageSize < rows.length) {
      const more = document.createElement("button");
      more.textContent = "Show more";
      more.dataset.autoLoad = "true";
      more.onclick = () => {
        if (signal.aborted || !parent.contains(more)) {
          return;
        }
        const focused = more === document.activeElement;
        more.remove();
        append();
        if (focused) {
          pages[index + 1]?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true });
        }
      };
      parent.append(more);
    }
    schedule();
  }
  if (resize) {
    window.addEventListener("scroll", schedule, { passive: true, signal });
    window.addEventListener("resize", schedule, { signal });
  }
  signal.addEventListener(
    "abort",
    () => {
      resize?.disconnect();
      cancelAnimationFrame(frame);
    },
    { once: true },
  );
  append();
}
