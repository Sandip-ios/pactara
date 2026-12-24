import { describe, expect, it, vi } from "vitest";
import { IMPORT_SHEET_REQUEST_MS, onImportSheetRequest, requestImportSheet, takeImportSheetRequest } from "../import-sheet-request";

describe("asking for the paste-a-link sheet from the scanning screen", () => {
  it("hands the request out once, with the reel that failed", () => {
    requestImportSheet("DhFX9Bkxht7", 1000);
    expect(takeImportSheetRequest(1500)).toEqual({ skipShortcode: "DhFX9Bkxht7", at: 1000 });
    expect(takeImportSheetRequest(1600)).toBeNull();
  });

  it("drops a request nobody picked up in time", () => {
    requestImportSheet(null, 1000);
    expect(takeImportSheetRequest(1000 + IMPORT_SHEET_REQUEST_MS)).toBeNull();
    expect(takeImportSheetRequest(1001)).toBeNull();
  });

  it("tells the page that is listening", () => {
    const heard = vi.fn();
    const stop = onImportSheetRequest(heard);
    requestImportSheet(null, 1000);
    expect(heard).toHaveBeenCalledTimes(1);
    stop();
    requestImportSheet(null, 2000);
    expect(heard).toHaveBeenCalledTimes(1);
    takeImportSheetRequest(2000);
  });
});
