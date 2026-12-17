import { randomInt } from "node:crypto";

// No look-alike characters (0/O, 1/l/I), so it can be read out or typed from a note.
const LOWER = "abcdefghijkmnpqrstuvwxyz";
const UPPER = "ABCDEFGHJKLMNPQRSTUVWXYZ";
const DIGITS = "23456789";
const ALL = LOWER + UPPER + DIGITS;

/** Random temporary password with at least one lowercase, uppercase and digit. */
export function generateTemporaryPassword(length = 12): string {
  if (length < 8) throw new Error("Temporary passwords must be at least 8 characters");
  const chars = [
    LOWER[randomInt(LOWER.length)],
    UPPER[randomInt(UPPER.length)],
    DIGITS[randomInt(DIGITS.length)],
  ];
  while (chars.length < length) chars.push(ALL[randomInt(ALL.length)]);
  // Fisher–Yates shuffle so the required characters aren't always first.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
