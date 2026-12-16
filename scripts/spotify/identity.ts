export function recordingCode(input: string | null) {
  const code = input?.toUpperCase().replaceAll(/[-\s]/g, "");
  if (!code || !/^[A-Z]{2}[A-Z0-9]{3}\d{7}$/.test(code)) {
    return null;
  }
  return `isrc:${code}`;
}

export function releaseCode(input: string | null) {
  const code = input?.trim();
  if (!code || !/^\d{12,14}$/.test(code) || /^0+$/.test(code)) {
    return null;
  }
  const gtin = code.padStart(14, "0");
  const sum = gtin
    .split("")
    .reduce((total, digit, index) => total + Number(digit) * (index % 2 === 0 ? 3 : 1), 0);
  return sum % 10 === 0 ? `gtin:${gtin}` : null;
}
