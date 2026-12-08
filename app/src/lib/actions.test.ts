import { describe, expect, it } from "vitest";
import { actionKey, parseActions } from "./actions";

describe("parseActions", () => {
  const md = "## Action items\n- [ ] Stripe in staging - Priya (Friday)\n- [x] Book QA contractor\n- plain bullet\n";
  it("reads open and done tasks and ignores plain bullets", () => {
    expect(parseActions(md, "m1", {}).map((a) => [a.text, a.done])).toEqual([
      ["Stripe in staging - Priya (Friday)", false],
      ["Book QA contractor", true],
    ]);
  });
  it("lets a saved tick override the summary", () => {
    const items = parseActions(md, "m1", { [actionKey("m1", "Stripe in staging - Priya (Friday)")]: true, [actionKey("m1", "Book QA contractor")]: false });
    expect(items.map((a) => a.done)).toEqual([true, false]);
  });
});
