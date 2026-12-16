export function watchPlaylistScroll(root: HTMLElement) {
  if (typeof IntersectionObserver === "undefined") {
    return () => undefined;
  }
  let button: HTMLButtonElement | null = null;
  let ready = false;
  const observer = new IntersectionObserver(
    (entries) => {
      if (
        !document.hidden &&
        button &&
        !button.disabled &&
        button.dataset.autoLoad === "true" &&
        entries.some((e) => e.isIntersecting)
      ) {
        button.click();
      }
    },
    { rootMargin: "500px", threshold: 0.1 },
  );
  const connect = () => {
    const next = root.querySelector<HTMLButtonElement>(".more-playlists");
    const available = !!next && !next.disabled && next.dataset.autoLoad === "true";
    if (next === button && available === ready) {
      return;
    }
    observer.disconnect();
    button = next;
    ready = available;
    if (button && ready) {
      observer.observe(button);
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
      ready = false;
      connect();
    }
  };
  document.addEventListener("visibilitychange", becameVisible);
  connect();
  return () => {
    observer.disconnect();
    mutation.disconnect();
    document.removeEventListener("visibilitychange", becameVisible);
  };
}
