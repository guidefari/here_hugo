export const supplementaryLicense = "https://creativecommons.org/licenses/by-nc-sa/3.0/";
export function normalizeMusicName(value: string) {
  return value
    .normalize("NFKD")
    .replaceAll(/\p{M}/gu, "")
    .toLocaleLowerCase()
    .replaceAll(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
