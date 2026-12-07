export function isExternalHref(href: string) {
  return /^https?:\/\//iu.test(href);
}

export function externalLinkAttrs(href: string) {
  const external = isExternalHref(href);
  return {
    target: external ? "_blank" : undefined,
    rel: external ? "noopener noreferrer" : undefined,
  };
}
