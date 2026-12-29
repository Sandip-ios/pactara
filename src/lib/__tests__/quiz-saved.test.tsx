import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { QuizSaved } from "../../components/quiz/QuizSaved";
import { parseSavedPage, type SavedPage } from "../quiz/quiz-saved-page";

const base: SavedPage = {
  name: "Maya",
  email: "maya@example.com",
  ageNote: false,
  newAccount: true,
  cards: { workout: { name: "Bridge day", photo: "band" }, meal: null },
  utm: {},
};
const line = "Your first 7 days are free. No card needed.";
const render = (page: SavedPage) => renderToStaticMarkup(<QuizSaved page={page} onAppStore={() => undefined} />);

describe("the saved quiz plan free-week line", () => {
  it("shows for a new quiz account, and not for an existing account", () => {
    expect(render(base)).toContain(line);
    expect(render({ ...base, newAccount: false })).not.toContain(line);
  });

  it("hides when an older saved page has no account information", () => {
    const { newAccount: _ignored, ...unknown } = base;
    const page = parseSavedPage(unknown);
    expect(page).not.toBeNull();
    expect(render(page!)).not.toContain(line);
  });
});
