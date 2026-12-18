import { describe, expect, it } from "vitest";
import {
  isProvinceBoundaryCollection,
  provinceAtCoordinates,
  type ProvinceBoundaryCollection,
} from "@/lib/province-location";

const boundaries: ProvinceBoundaryCollection = {
  features: [
    {
      properties: { shapeName: "Harare" },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [30, -18],
            [32, -18],
            [32, -16],
            [30, -16],
            [30, -18],
          ],
        ],
      },
    },
  ],
};

describe("province location lookup", () => {
  it("maps a coordinate inside a province boundary", () => {
    expect(provinceAtCoordinates(31, -17, boundaries)).toBe("Harare");
  });

  it("classifies coordinates outside Zimbabwe province boundaries as Diaspora", () => {
    expect(provinceAtCoordinates(28, -25, boundaries)).toBe("Diaspora");
  });

  it("rejects malformed boundary data", () => {
    expect(isProvinceBoundaryCollection({ features: [{ properties: {}, geometry: {} }] })).toBe(
      false,
    );
  });
});
