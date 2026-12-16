export function subscribePrices(
  onPrice: (price: number) => void,
  emit: (line: string) => void,
): () => void {
  let price = 100;
  emit("subscribed");
  const timer = setInterval(() => {
    price += 1;
    emit(`published price ${price}`);
    onPrice(price);
  }, 100);
  return () => {
    clearInterval(timer);
    emit("subscription released");
  };
}
