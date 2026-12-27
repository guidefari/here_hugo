export async function prepareScenario(name: string) {
  if (name === "passive") {
    return;
  }
  if (!["m54-cutaway", "m54-solid", "m54-exploded"].includes(name)) {
    throw new Error(`Unknown performance scenario: ${name}`);
  }
  if (location.pathname.replace(/\/$/, "") !== "/m54") {
    throw new Error("M54 scenarios require the whole-engine /m54 overview");
  }
  if (document.querySelector('[data-performance-profile="m54"]') === null) {
    throw new Error("Open the development study with ?profile=1 to measure the M54 stage");
  }
  const controls = document.querySelector(".m54-controls");
  if (controls === null) {
    throw new Error("The M54 controls are not ready");
  }
  const button = (label: string) => {
    const found = [...controls.querySelectorAll("button")].find(
      (item) => item.textContent?.trim() === label || item.getAttribute("aria-label") === label,
    );
    if (found === undefined) {
      throw new Error(`Missing scenario control: ${label}`);
    }
    return found;
  };
  const pause = [...controls.querySelectorAll("button")].find(
    (item) => item.textContent?.trim() === "Pause",
  );
  pause?.click();
  button("2.2 litre, M54B22").click();
  const cutaway = button("Cutaway");
  const wantsCutaway = name !== "m54-solid";
  if ((cutaway.getAttribute("aria-pressed") === "true") !== wantsCutaway) {
    cutaway.click();
  }
  const explode = controls.querySelector<HTMLInputElement>("input#m54-explode");
  const crank = controls.querySelector<HTMLInputElement>("input#m54-crank");
  if (explode === null || crank === null) {
    throw new Error("Missing scenario sliders");
  }
  explode.value = name === "m54-exploded" ? "100" : "0";
  explode.dispatchEvent(new Event("input", { bubbles: true }));
  crank.value = "40";
  crank.dispatchEvent(new Event("input", { bubbles: true }));
  button("Slow").click();
  await new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}
