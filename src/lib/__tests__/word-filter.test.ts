import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { buildWordFilter, isBlockedWordsError, normalizeForFilter } from "../word-filter";

// The real product list, read from the migration that ships it.
const sql = readFileSync("drizzle/migrations/0140_offensive_word_filter.sql", "utf8");
const terms = [...sql.matchAll(/\('([a-z ]+)', '(?:slur|hate|harassment|threat)'\)/g)].map((m) => m[1]!);
const blocked = buildWordFilter(terms);

describe("word filter", () => {
  it("loads the shipped list", () => expect(terms.length).toBeGreaterThan(80));

  it.each(["nigger", "You FAGGOT", "what a retard", "spics", "white power", "jailbait", "slut"])("blocks %s", (t) => expect(blocked(t)).toBe(true));

  it.each(["n1gg3r", "f@g", "r@pist", "N i g g e r", "n.i.g.g.e.r", "f-a-g", "niiiiiggerrrr", "faaaag!", "spïc", "k_y_s"])("blocks evasion %s", (t) => expect(blocked(t)).toBe(true));

  it.each(["just kys", "kill yourself", "Kill   your-self", "kill urself", "I'll kill you", "i hope you die", "go kill yourself lol", "drink bleach"])("blocks threat %s", (t) => expect(blocked(t)).toBe(true));

  it.each(["assess", "Scunthorpe", "cocktail", "grape", "therapist", "raccoon", "cocoon", "Niger", "Pakistan", "spicy", "drape", "class", "5 pics of my workout", "this workout will kill you", "kill it today", "Bass lessons"])("lets %s pass", (t) => expect(blocked(t)).toBe(false));

  it.each(["damn", "shit that was hard", "fuck yeah", "kick ass workout", "hell of a run", "leg day is a bitch"])("allows casual swearing: %s", (t) => expect(blocked(t)).toBe(false));

  it("empty text passes", () => { expect(blocked("")).toBe(false); expect(blocked(null)).toBe(false); });

  it("normalises like the database", () => expect(normalizeForFilter("Çà  v4 bien!")).toBe("ca va bien!"));

  it("recognises the server error", () => {
    expect(isBlockedWordsError({ message: "PACTARA_BLOCKED_WORDS", code: "P0001" })).toBe(true);
    expect(isBlockedWordsError(new Error("PACTARA_BLOCKED_WORDS"))).toBe(true);
    expect(isBlockedWordsError(new Error("network"))).toBe(false);
  });
});
