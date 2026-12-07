type PagefindUIOptions = {
  element: HTMLElement;
  showImages: boolean;
  showSubResults: boolean;
  resetStyles: boolean;
  autofocus: boolean;
  excerptLength: number;
  translations: Record<string, string>;
};

type PagefindUIInstance = {
  destroy: () => void;
};

declare global {
  interface Window {
    PagefindUI?: new (options: PagefindUIOptions) => PagefindUIInstance;
  }
}

const dialogId = "search-modal";
const rootId = "pagefind-ui-root";
const pagefindCss = "/pagefind/pagefind-ui.css";
const pagefindJs = "/pagefind/pagefind-ui.js";

const devHint =
  "Search is not available in dev mode. Run <code>bun build</code> and serve <code>apps/v2/dist</code> to use search.";
const loadFailure = "Search couldn't load. Try again.";

function showLoadFailure(root: HTMLElement) {
  const message = document.createElement("p");
  message.style.padding = "1rem";
  message.style.color = "var(--color-muted-strong)";
  message.style.fontSize = "0.875rem";
  if (import.meta.env.DEV) {
    message.innerHTML = devHint;
  } else {
    message.textContent = loadFailure;
  }
  root.replaceChildren(message);
}

export function bindSearchModal(): (() => void) | null {
  const dialog = Array.from(document.getElementsByTagName("dialog")).find(
    (element) => element.id === dialogId,
  );
  const root = document.getElementById(rootId);
  if (!dialog || !root) {
    return null;
  }
  return bindDialog(dialog, root);
}

function bindDialog(dialog: HTMLDialogElement, root: HTMLElement): () => void {
  const controller = new AbortController();
  const { signal } = controller;

  let pagefindUI: PagefindUIInstance | null = null;
  let loading: Promise<void> | null = null;

  async function loadPagefind() {
    try {
      if (!document.querySelector(`link[href$="${pagefindCss}"]`)) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = pagefindCss;
        document.head.append(link);
      }
      if (!window.PagefindUI) {
        await import(/* @vite-ignore */ pagefindJs);
      }
      if (signal.aborted) {
        return;
      }
      const PagefindUI = window.PagefindUI;
      if (!PagefindUI) {
        throw new Error("PagefindUI is not defined");
      }
      root.replaceChildren();
      pagefindUI = new PagefindUI({
        element: root,
        showImages: false,
        showSubResults: false,
        resetStyles: true,
        autofocus: true,
        excerptLength: 20,
        translations: {
          placeholder: "Search notes, tags, and topics…",
          search_label: "Search the garden",
          input_hint: "Results appear as you type",
        },
      });
    } catch (error) {
      if (signal.aborted) {
        return;
      }
      reportError(error);
      showLoadFailure(root);
    }
  }

  function ensurePagefind() {
    if (pagefindUI || loading) {
      return;
    }
    loading = loadPagefind().finally(() => {
      if (!pagefindUI) {
        loading = null;
      }
    });
  }

  function open() {
    if (typeof dialog.showModal === "function") {
      dialog.showModal();
    }
    ensurePagefind();
  }

  function close() {
    if (dialog.open) {
      dialog.close();
    }
  }

  document.addEventListener(
    "keydown",
    (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (dialog.open) {
          close();
        } else {
          open();
        }
        return;
      }
      if (event.key === "Escape" && dialog.open) {
        close();
      }
    },
    { signal },
  );

  document.addEventListener(
    "click",
    (event) => {
      const path = event.composedPath();
      const fromToggle = Array.from(document.querySelectorAll("[data-search-toggle]")).some(
        (toggle) => path.includes(toggle),
      );
      if (fromToggle) {
        event.preventDefault();
        open();
        return;
      }
      if (event.target === dialog) {
        close();
      }
    },
    { signal },
  );

  return () => {
    controller.abort();
    close();
    pagefindUI?.destroy();
  };
}

export function installSearchModal(): () => void {
  let cleanup: (() => void) | null = null;

  const init = () => {
    cleanup ??= bindSearchModal();
  };
  const release = () => {
    cleanup?.();
    cleanup = null;
  };

  const controller = new AbortController();
  const { signal } = controller;
  document.addEventListener("astro:before-swap", release, { signal });
  document.addEventListener("astro:page-load", init, { signal });
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true, signal });
  } else {
    init();
  }

  return () => {
    controller.abort();
    release();
  };
}
