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

// ---- One utterance → name, phone and email ------------------------------------------

export type ContactParts = { name?: string; phone?: string; email?: string };

// Chrome's Malayalam recogniser writes English words in Malayalam script.
const ML_WORDS: [RegExp, string][] = [
  [/അറ്റ്/g, " at "], [/ഡോട്ട്/g, " dot "], [/ജിമെയിൽ/g, "gmail"], [/കോം/g, "com"],
  [/അണ്ടർസ്കോർ/g, " underscore "], [/യാഹൂ/g, "yahoo"],
];

const EMAIL_SPOKEN =
  /([\p{L}\d._-]+(?:\s+(?:dot|underscore|dash|hyphen)\s+[\p{L}\d]+)*)\s*(?:@|\bat the rate(?: of)?\b|\bat\b)\s*([a-z\d-]+(?:\s*(?:\.|\bdot\b)\s*[a-z\d-]+)+)/iu;

const PHONE_TOKEN = /^(?:\+?\d+|zero|oh|one|two|three|four|five|six|seven|eight|nine|double|triple|plus)$/i;

// Words that introduce a value rather than being part of the name.
const LABEL_WORDS =
  /\b(?:my|name|is|phone|mobile|number|no|num|email|e-mail|mail|id|and|aanu|anu|hai|ആണ്|നമ്പർ|ഫോൺ|ഇമെയിൽ|मेरा|नाम|है|नंबर|ईमेल|mera|naam|ente|peru|ente peru)\b/giu;

const NAME_PATTERNS: RegExp[] = [
  /(?:my name is|my name's|name is|i am|i'm|this is)\s+(.+?)(?=\s*(?:[,.;]|\band\b|\bmy\b|\bphone\b|\bmobile\b|\bnumber\b|\bemail\b|\be-mail\b|$))/iu,
  /(?:ente\s+peru|ente\s+per)\s+(.+?)(?=\s*(?:[,.;]|\baanu\b|\banu\b|\bnumber\b|\bphone\b|\bemail\b|$))/iu,
  /എന്റെ\s+പേര്\s+(.+?)(?=\s*(?:[,.;]|ആണ്|നമ്പർ|ഫോൺ|ഇമെയിൽ|$))/u,
  /(?:mera\s+naam)\s+(.+?)(?=\s*(?:[,.;]|\bhai\b|\bnumber\b|\bphone\b|\bemail\b|$))/iu,
  /मेरा\s+नाम\s+(.+?)(?=\s*(?:[,.;।]|है|नंबर|ईमेल|$))/u,
];

/**
 * "My name is Athira, number 98470 01234, email athira at gmail dot com"
 * → { name: "Athira", phone: "9847001234", email: "athira@gmail.com" }.
 * Only what was clearly said is returned; nothing is guessed.
 */
export function parseContact(raw: string): ContactParts {
  let text = ` ${raw} `;
  for (const [re, en] of ML_WORDS) text = text.replace(re, en);
  const out: ContactParts = {};

  const em = text.match(EMAIL_SPOKEN);
  if (em) {
    out.email = spokenEmail(`${em[1]} at ${em[2]}`).replace(/^(?:email|mail|id|is)+/, "");
    text = text.replace(em[0], " , ");
  }

  // Longest run of number-ish words with at least 7 digits.
  const tokens = text.split(/(\s+|[,;:])/);
  let best = { digits: "", start: -1, end: -1 };
  for (let i = 0; i < tokens.length; i++) {
    if (!PHONE_TOKEN.test(tokens[i].replace(/-/g, ""))) continue;
    let j = i;
    const run: string[] = [];
    while (j < tokens.length && (PHONE_TOKEN.test(tokens[j].replace(/-/g, "")) || /^\s+$/.test(tokens[j]) || tokens[j] === "")) {
      run.push(tokens[j]);
      j++;
    }
    const digits = spokenPhone(run.join(" "));
    if (digits.replace(/\D/g, "").length > best.digits.replace(/\D/g, "").length) best = { digits, start: i, end: j };
    i = j;
  }
  if (best.digits.replace(/\D/g, "").length >= 7) {
    out.phone = best.digits;
    tokens.splice(best.start, best.end - best.start, " , ");
    text = tokens.join("");
  }

  for (const re of NAME_PATTERNS) {
    const m = text.match(re);
    if (m && m[1].trim()) {
      out.name = spokenName(m[1].replace(/\s+(?:aanu|anu|hai|ആണ്|है)$/iu, ""));
      break;
    }
  }
  if (!out.name && (out.phone || out.email)) {
    // No "my name is", but clearly contact details: a short leftover (1–4 words) is the name.
    // Without a number or email we don't guess ("um sorry" is not a name).
    const rest = text.replace(LABEL_WORDS, " ").replace(/[,.;:!?।]/g, " ").replace(/\s+/g, " ").trim();
    const words = rest ? rest.split(" ") : [];
    if (words.length >= 1 && words.length <= 4 && /\p{L}/u.test(rest)) out.name = spokenName(rest);
  }
  return out;
}

/** True when text dropped into the name field is clearly a whole "name + number/email" sentence. */
export function looksLikeFullContact(text: string): boolean {
  const p = parseContact(text);
  return Boolean(p.phone || p.email);
}
