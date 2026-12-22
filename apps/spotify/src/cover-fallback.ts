export function settleFailedImage(image: HTMLImageElement) {
  if (image.hasAttribute("srcset")) {
    image.removeAttribute("srcset");
    return;
  }
  image.style.visibility = "hidden";
}
