import { describe, expect, it } from "vitest";
import {
  canLoadSharpMealPhoto,
  explorePhotoUrl,
  type MealPhotoConnection,
} from "../explore/explore-photos";

describe("Discover meal photos", () => {
  it("keeps the existing 520px address for the swiper's first photo", () => {
    expect(explorePhotoUrl("berry-protein-oats", "m")).toBe(
      "/meal-photos-m/berry-protein-oats.webp",
    );
  });

  it.each<[MealPhotoConnection | undefined, boolean]>([
    [undefined, true],
    [{ saveData: false, effectiveType: "4g" }, true],
    [{ saveData: false, effectiveType: "3g" }, true],
    [{ saveData: true, effectiveType: "4g" }, false],
    [{ saveData: false, effectiveType: "2g" }, false],
    [{ saveData: false, effectiveType: "slow-2g" }, false],
  ])("allows the optional 720px upgrade only on a suitable connection", (connection, allowed) => {
    expect(canLoadSharpMealPhoto(connection)).toBe(allowed);
  });
});
