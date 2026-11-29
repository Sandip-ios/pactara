import { describe, expect, it } from "vitest";
import { chatEmptyLine } from "../chat-empty";

describe("chatEmptyLine", () => {
  it("name and emoji", () => expect(chatEmptyLine("Morning Runners", "🔥")).toBe("Be the first to say something to 🔥 Morning Runners!"));
  it("name without emoji", () => expect(chatEmptyLine("Morning Runners", null)).toBe("Be the first to say something to Morning Runners!"));
  it("missing name", () => {
    expect(chatEmptyLine("", "🔥")).toBe("Be the first to say something!");
    expect(chatEmptyLine("  ", undefined)).toBe("Be the first to say something!");
  });
});
