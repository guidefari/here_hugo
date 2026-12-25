export interface StdlibDoc {
  readonly summary: string;
  readonly mdnUrl: string;
}

const MDN = "https://developer.mozilla.org/en-US/docs/Web";

/**
 * Curated MDN summaries + reference URLs for standard JS/Web symbols whose
 * TypeScript lib declarations either omit prose or omit an MDN link.
 */
export const STDLIB_DOCS = {
  WeakRef: {
    summary:
      "Holds a weak reference to an object so you can observe it without preventing garbage collection.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/WeakRef`,
  },
  deref: {
    summary:
      "Returns the WeakRef target object if it is still in memory, or undefined once the garbage collector has reclaimed it.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/WeakRef/deref`,
  },
  Map: {
    summary:
      "Key-value collection that holds strong references to all keys and values until they are explicitly deleted or cleared.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Map`,
  },
  "Map.set": {
    summary:
      "Adds or updates a key-value entry in the Map, keeping a strong reference to the value.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Map/set`,
  },
  "Map.delete": {
    summary: "Removes the entry for a key from the Map so its value can be garbage-collected.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Map/delete`,
  },
  WeakMap: {
    summary:
      "Key-value collection with object keys held weakly: once no other reference to a key exists, its entry can be garbage-collected.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/WeakMap`,
  },
  "WeakMap.set": {
    summary:
      "Associates a value with an object key in the WeakMap without preventing the key from being garbage-collected.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/WeakMap/set`,
  },
  "Map.size": {
    summary: "Returns the number of key-value entries currently stored in the Map.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Map/size`,
  },
  "Map.keys": {
    summary:
      "Returns an iterator over the Map's keys in insertion order, so keys().next().value yields the oldest entry.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Map/keys`,
  },
  next: {
    summary:
      "Advances an iterator by one step and returns { value, done } for the next item in the sequence.",
    mdnUrl: `${MDN}/JavaScript/Reference/Iteration_protocols#the_iterator_protocol`,
  },
  Array: {
    summary:
      "Ordered list object; new Array(n) allocates an array with length n (used here to give each view a noticeable memory footprint).",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Array`,
  },
  push: {
    summary: "Appends one or more elements to the end of an array and returns its new length.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Array/push`,
  },
  filter: {
    summary:
      "Creates a shallow copy containing only the array elements for which the predicate returns truthy.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Array/filter`,
  },
  createElement: {
    summary: "Creates a new detached HTML element with the specified tag name.",
    mdnUrl: `${MDN}/API/Document/createElement`,
  },
  querySelector: {
    summary: "Returns the first Element matching the given CSS selector, or null if none match.",
    mdnUrl: `${MDN}/API/Document/querySelector`,
  },
  append: {
    summary: "Inserts a set of Node or string objects after the last child of the target element.",
    mdnUrl: `${MDN}/API/Element/append`,
  },
  innerHTML: {
    summary: "Parses an HTML string and replaces the element's descendant DOM nodes with it.",
    mdnUrl: `${MDN}/API/Element/innerHTML`,
  },
  repeat: {
    summary: "Constructs and returns a new string containing the specified number of copies.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/String/repeat`,
  },
  Promise: {
    summary:
      "Represents the eventual completion (or failure) of an asynchronous operation and its resulting value.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Promise`,
  },
  race: {
    summary:
      "Returns a promise that settles as soon as any promise in the iterable settles, adopting that first promise's value or rejection.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Promise/race`,
  },
  then: {
    summary:
      "Attaches fulfillment/rejection callbacks to a promise and stores them on that promise until it settles.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Promise/then`,
  },
  resolve: {
    summary: "Returns a Promise resolved with the given value.",
    mdnUrl: `${MDN}/JavaScript/Reference/Global_Objects/Promise/resolve`,
  },
  EventTarget: {
    summary:
      "Base interface for objects (like window, document, or custom emitters) that receive events and retain registered listeners until removed.",
    mdnUrl: `${MDN}/API/EventTarget`,
  },
  addEventListener: {
    summary:
      "Registers a callback on an EventTarget. The target keeps a strong reference to the callback until removed or aborted via signal.",
    mdnUrl: `${MDN}/API/EventTarget/addEventListener`,
  },
  AbortController: {
    summary:
      "Controller whose AbortSignal lets you cancel requests or detach event listeners in one call to abort().",
    mdnUrl: `${MDN}/API/AbortController`,
  },
  signal: {
    summary:
      "An AbortSignal passed to fetch() or addEventListener() so aborting the controller cleans up automatically.",
    mdnUrl: `${MDN}/API/AbortSignal`,
  },
  abort: {
    summary:
      "Aborts the controller's signal, notifying listeners and automatically removing any event listeners registered with { signal }.",
    mdnUrl: `${MDN}/API/AbortController/abort`,
  },
  setInterval: {
    summary:
      "Repeatedly invokes a callback on a fixed delay. The runtime timer queue roots the callback until clearInterval() is called.",
    mdnUrl: `${MDN}/API/Window/setInterval`,
  },
  clearInterval: {
    summary: "Cancels a repeating timer created by setInterval(), releasing its callback for GC.",
    mdnUrl: `${MDN}/API/Window/clearInterval`,
  },
  remove: {
    summary:
      "Detaches an Element from the DOM tree. It is only freed once no JavaScript references remain to it or any of its descendants.",
    mdnUrl: `${MDN}/API/Element/remove`,
  },
  firstChild: {
    summary:
      "Returns a node's first child. Holding a reference to any child node keeps its parent and whole detached DOM subtree alive.",
    mdnUrl: `${MDN}/API/Node/firstChild`,
  },
} as const satisfies Record<string, StdlibDoc>;

const stdlibDocByKey = new Map<string, StdlibDoc>(Object.entries(STDLIB_DOCS));

export function lookupStdlibDoc(symbol: string, container?: string): StdlibDoc | undefined {
  if (container !== undefined) {
    const qualified = stdlibDocByKey.get(`${container}.${symbol}`);
    if (qualified !== undefined) {
      return qualified;
    }
  }
  return stdlibDocByKey.get(symbol);
}

export interface CleanedDoc {
  readonly summary?: string;
  readonly mdnUrl?: string;
}

export function cleanTsDoc(raw: string): CleanedDoc {
  const mdnMatch = raw.match(/\[MDN Reference\]\((https:\/\/developer\.mozilla\.org\/[^)]+)\)/);
  const mdnUrl = mdnMatch?.[1];
  const cleaned = raw
    .replaceAll(/\[MDN Reference\]\([^)]+\)/g, "")
    .replaceAll("**`", "`")
    .replaceAll("`**", "`")
    .replaceAll("**", "")
    .replaceAll(/\s*\n\s*/g, " ")
    .trim();
  if (cleaned.length > 0 && mdnUrl !== undefined) {
    return { summary: cleaned, mdnUrl };
  }
  if (cleaned.length > 0) {
    return { summary: cleaned };
  }
  if (mdnUrl !== undefined) {
    return { mdnUrl };
  }
  return {};
}
