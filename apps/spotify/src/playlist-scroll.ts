export function watchPlaylistScroll(root: HTMLElement) {
  if (typeof IntersectionObserver === "undefined") {
    return () => undefined;
  }
  const observed = new Set<HTMLButtonElement>();
  root.classList.add("auto-scroll");
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const button = entry.target.closest<HTMLButtonElement>("button");
        if (
          entry.isIntersecting &&
          !document.hidden &&
          button &&
          observed.has(button) &&
          !button.disabled &&
          button.dataset.autoLoad === "true" &&
          root.contains(button)
        ) {
          button.click();
        }
      }
    },
    { rootMargin: "500px", threshold: 0.1 },
  );
  const connect = () => {
    const next = new Set(
      root.querySelectorAll<HTMLButtonElement>('button[data-auto-load="true"]:enabled'),
    );
    for (const button of observed) {
      if (!next.has(button)) {
        observer.unobserve(button);
        observed.delete(button);
      }
    }
    for (const button of next) {
      if (!observed.has(button)) {
        observed.add(button);
        observer.observe(button);
      }
    }
  };
  const mutation = new MutationObserver(connect);
  mutation.observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["disabled", "data-auto-load"],
  });
  const becameVisible = () => {
    if (!document.hidden) {
      observer.disconnect();
      observed.clear();
      connect();
    }
  };
  document.addEventListener("visibilitychange", becameVisible);
  connect();
  return () => {
    root.classList.remove("auto-scroll");
    observer.disconnect();
    mutation.disconnect();
    document.removeEventListener("visibilitychange", becameVisible);
  };
}
