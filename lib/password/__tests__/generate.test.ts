import "./crypto-polyfill";
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CHARSET, DEFAULT_SYMBOLS, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from "../constants";
import { buildCharset, generatePassphrase, generatePassword, type RandomPasswordOptions } from "../generate";
import { isPasswordLength, PASSWORD_LENGTHS } from "../length-landings";
import { randomIndex } from "../rng";

const base: RandomPasswordOptions = {
  length: 16,
  upper: true,
  lower: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: false,
  customSymbols: "",
  noRepeat: false,
};

const FLAGS = ["upper", "lower", "digits", "symbols"] as const;
const LENGTHS = [...PASSWORD_LENGTHS, 64, MAX_PASSWORD_LENGTH];

function poolFor(flag: (typeof FLAGS)[number], opts: RandomPasswordOptions): string {
  if (flag === "symbols") return opts.customSymbols.trim() || DEFAULT_SYMBOLS;
  return CHARSET[flag];
}

function usable(set: string, excludeAmbiguous: boolean): string {
  const filtered = excludeAmbiguous ? [...set].filter((c) => !"O0l1I|".includes(c)).join("") : set;
  return [...new Set(filtered)].join("");
}

function includesSet(value: string, set: string): boolean {
  return [...value].some((c) => set.includes(c));
}

describe("generatePassword", () => {
  it("returns exact length", () => {
    const r = generatePassword({ ...base, length: 24 });
    assert.equal(r.error, undefined);
    assert.equal(r.value.length, 24);
  });

  it("guarantees every enabled category from the real character sets", () => {
    for (let mask = 1; mask < 1 << FLAGS.length; mask++) {
      const enabled = FLAGS.filter((_, i) => mask & (1 << i));
      for (const length of LENGTHS) {
        const opts: RandomPasswordOptions = {
          ...base,
          length,
          upper: enabled.includes("upper"),
          lower: enabled.includes("lower"),
          digits: enabled.includes("digits"),
          symbols: enabled.includes("symbols"),
        };
        const result = generatePassword(opts);
        assert.equal(result.error, undefined, `${enabled.join("+")} @ ${length}`);
        assert.equal(result.value.length, length);
        const allowed = enabled.map((flag) => usable(poolFor(flag, opts), false)).join("");
        for (const ch of result.value) assert.ok(allowed.includes(ch), ch);
        for (const flag of enabled) {
          const set = usable(poolFor(flag, opts), false);
          assert.ok(includesSet(result.value, set), `${flag} missing from ${result.value}`);
        }
      }
    }
  });

  it("still guarantees a category after ambiguous characters are removed", () => {
    const result = generatePassword({ ...base, length: 32, excludeAmbiguous: true });
    assert.equal(result.error, undefined);
    assert.equal(/[O0l1I|]/.test(result.value), false);
    for (const flag of FLAGS) {
      const set = usable(poolFor(flag, base), true);
      assert.ok(set.length > 0);
      assert.ok(includesSet(result.value, set));
    }
  });

  it("uses a custom symbol set when one is supplied", () => {
    const custom = "★☆";
    const result = generatePassword({ ...base, length: 20, customSymbols: custom, upper: false, lower: false, digits: false });
    assert.equal(result.error, undefined);
    assert.ok([...result.value].every((c) => custom.includes(c)));
    assert.ok([...result.value].some((c) => custom.includes(c)));
  });

  it("does not repeat characters when that option is on", () => {
    const result = generatePassword({ ...base, length: 20, noRepeat: true });
    assert.equal(result.error, undefined);
    assert.equal(new Set(result.value).size, result.value.length);
  });

  it("errors when no-repeat pool too small", () => {
    const r = generatePassword({
      ...base,
      length: 100,
      upper: true,
      lower: false,
      digits: false,
      symbols: false,
      noRepeat: true,
    });
    assert.ok(r.error);
  });

  it("accepts only the published password-length slugs", () => {
    for (const n of PASSWORD_LENGTHS) assert.equal(isPasswordLength(String(n)), true);
    assert.equal(isPasswordLength("16abc"), false);
    assert.equal(isPasswordLength("08"), false);
    assert.equal(isPasswordLength(String(MIN_PASSWORD_LENGTH - 1)), false);
  });

  it("buildCharset fails with no categories", () => {
    const b = buildCharset({
      ...base,
      upper: false,
      lower: false,
      digits: false,
      symbols: false,
    });
    assert.ok(b.error);
  });

  it("draws passphrase words from the full list without hanging", () => {
    const result = generatePassphrase({ wordCount: 5, separator: "-", capitalize: false, numberSuffix: false });
    assert.equal(result.value.split("-").length, 5);
    const index = randomIndex(1296);
    assert.ok(index >= 0 && index < 1296);
  });
});
