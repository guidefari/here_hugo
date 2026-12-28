export function settleFailedImage(image: HTMLImageElement) {
  if (image.hasAttribute("srcset")) {
    image.removeAttribute("srcset");
    return;
  }
  const layer = image.parentElement?.hasAttribute("data-image-fallback")
    ? image.parentElement
    : image;
  layer.style.visibility = "hidden";
}
