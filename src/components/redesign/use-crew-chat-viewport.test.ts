import { describe, expect, it } from "vitest";
import { crewChatViewport } from "./use-crew-chat-viewport";

describe("embedded crew chat viewport", () => {
  it("uses the whole closed viewport and retains bottom safe area", () => {
    expect(crewChatViewport(844, 0, 844)).toEqual({ height: 844, top: 0, keyboardOpen: false });
  });
  it("uses the visible keyboard height and offset without subtracting a header", () => {
    expect(crewChatViewport(508, 80, 844)).toEqual({ height: 508, top: 80, keyboardOpen: true });
  });
  it("does not treat small browser toolbar changes as a keyboard", () => {
    expect(crewChatViewport(800, 2, 844)).toEqual({ height: 800, top: 2, keyboardOpen: false });
  });
});