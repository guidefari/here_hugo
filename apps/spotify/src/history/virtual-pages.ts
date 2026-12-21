const pageSize = 25;

export function historyPages<T>(
  parent: HTMLElement,
  rows: ReadonlyArray<T>,
  render: (item: T) => HTMLElement,
  empty: string,
  signal: AbortSignal,
  auto = true,
) {
  parent.replaceChildren();
  if (!rows.length) {
    const message = document.createElement("p");
    message.className = "history-empty";
    message.textContent = empty;
    parent.append(message);
    return;
  }
  let shown = 0;
  function append() {
    if (signal.aborted) {
      return;
    }
    const page = document.createElement("section");
    page.className = "history-page";
    page.replaceChildren(...rows.slice(shown, shown + pageSize).map(render));
    shown += pageSize;
    parent.append(page);
    if (shown < rows.length) {
      const more = document.createElement("button");
      more.type = "button";
      more.className = "history-more";
      more.textContent = `Show more (${(rows.length - shown).toLocaleString("en-GB")} left)`;
      more.dataset.autoLoad = String(auto);
      more.onclick = () => {
        if (signal.aborted || !parent.contains(more)) {
          return;
        }
        const focused = more === document.activeElement;
        more.remove();
        const next = append();
        if (focused) {
          next?.querySelector<HTMLElement>("a,button")?.focus({ preventScroll: true });
        }
      };
      parent.append(more);
    }
    return page;
  }
  append();
}
