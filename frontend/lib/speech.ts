/**
 * Turn what a witness *said* into what a form field expects.
 * Speech recognisers return words ("nine eight four seven", "athira at gmail dot com");
 * these helpers make them typeable values. Pure functions — easy to test.
 */

const DIGITS: Record<string, string> = {
  zero: "0", oh: "0", one: "1", two: "2", three: "3", four: "4",
  five: "5", six: "6", seven: "7", eight: "8", nine: "9",
};

/** "plus nine one nine eight four seven double zero 1 2 3" → "+91984700123". */
export function spokenPhone(text: string): string {
  const words = text.toLowerCase().replace(/[-–,.]/g, " ").split(/\s+/).filter(Boolean);
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const repeat = w === "double" ? 2 : w === "triple" ? 3 : 0;
    if (repeat && i + 1 < words.length) {
      const next = DIGITS[words[i + 1]] ?? (/^\d$/.test(words[i + 1]) ? words[i + 1] : null);
      if (next) {
        out += next.repeat(repeat);
        i++;
        continue;
      }
    }
    if (w === "plus" && !out) out += "+";
    else if (DIGITS[w]) out += DIGITS[w];
    else out += w.replace(/[^\d+]/g, "").replace(/(?!^)\+/g, "");
  }
  return out;
}

/** "Athira dot v at gmail dot com" → "athira.v@gmail.com". */
export function spokenEmail(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+at\s+the\s+rate\s+(of\s+)?/g, "@")
    .replace(/\s+at\s+/g, "@")
    .replace(/\s+dot\s+/g, ".")
    .replace(/\s*(underscore|under score)\s*/g, "_")
    .replace(/\s*(dash|hyphen)\s*/g, "-")
    .replace(/\s+/g, "")
    .replace(/\.$/, "");
}

/** "My name is athira v" → "Athira V". Malayalam script is kept as spoken. */
export function spokenName(text: string): string {
  const name = text
    .trim()
    .replace(/^(my name is|my name's|i am|i'm|this is|it's|name is|ente peru|ente per)\s+/i, "")
    .replace(/[.。]+$/, "")
    .trim();
  return /[a-z]/i.test(name) ? name.replace(/\b\p{L}/gu, (c) => c.toUpperCase()) : name;
}
