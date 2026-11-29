export {};

if (window.location.pathname === "/gpu" || window.location.pathname.startsWith("/gpu/")) {
  await import("./gpu/entry");
} else {
  await import("./research-entry");
}
