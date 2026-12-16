import { expect, it } from "vitest";
import { recordingCode, releaseCode } from "./identity";

it("matches formatted recording codes but not names or incomplete codes", () => {
  expect(recordingCode("us-abc-22-12345")).toBe(recordingCode("USABC2212345"));
  expect(recordingCode("USABC2212345")).toBe("isrc:USABC2212345");
  expect(recordingCode("Untitled")).toBeNull();
  expect(recordingCode(null)).toBeNull();
});

it("normalizes UPC and EAN representations only after validating their check digit", () => {
  expect(releaseCode("036000291452")).toBe("gtin:00036000291452");
  expect(releaseCode("0036000291452")).toBe(releaseCode("036000291452"));
  expect(releaseCode("036000291453")).toBeNull();
  expect(releaseCode("000000000000")).toBeNull();
});
