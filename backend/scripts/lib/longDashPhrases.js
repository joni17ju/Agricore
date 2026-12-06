/**
 * Long-dash rewrites for course content, each written by hand so the sentence
 * reads naturally (see docs/writing-style.md). Used by fix-long-dashes.js for
 * the database; the same wording is in the seed data and the content files.
 * [before, after]; every occurrence is replaced.
 */
export const DASH_PHRASES = Object.freeze([
  ["Placeholder micrograph — replace with your own", "Placeholder micrograph: replace with your own"],
  ["Placeholder drawing — replace with your own photo", "Placeholder drawing: replace with your own photo"],
  ["necrosis and blight — dead brown tissue spreading through the leaf — and the sign", "necrosis and blight (dead brown tissue spreading through the leaf), and the sign"],
  ["no fungal threads, spores or ooze — as in tungro-infected rice, the cause is a virus.", "no fungal threads, spores or ooze. As in tungro-infected rice, the cause is a virus."],
  ["A lesion of dead tissue — necrosis, shown as", "A lesion of dead tissue (necrosis), shown as"],
  ["fungal threads (mycelium) and spores — signs of the pathogen — so the cause", "fungal threads (mycelium) and spores (signs of the pathogen), so the cause"],
  ["Bacterial ooze — a sticky or milky liquid from cut or diseased tissue — is a sign", "Bacterial ooze (a sticky or milky liquid from cut or diseased tissue) is a sign"],
  ["Supply stays flat while demand keeps rising — the shortage gets worse.", "Supply stays flat while demand keeps rising, so the shortage gets worse."],
  ["Increasing production — and protecting it from losses — is the direct response.", "Increasing production, and protecting it from losses, is the direct response."],
  ["Lady beetles are natural enemies — keeping them helps control aphids.", "Lady beetles are natural enemies. Keeping them helps control aphids."],
  ["Correct — mollusks that injure crops are pests and need management.", "Correct. Mollusks that injure crops are pests and need management."],
  ["weeds and pathogens — not only insects.", "weeds and pathogens, not only insects."],
  ["point to a disease — the right expert.", "point to a disease, so this is the right expert."],
  ["needs extension — bringing research-based IPM to farmers.", "needs extension, which brings research-based IPM to farmers."],
  ["spores of powdery mildew — a polycyclic disease spread by wind.", "spores of powdery mildew, a polycyclic disease spread by wind."],
  ["are late blight — a classic epidemic disease.", "are late blight, a classic epidemic disease."],
  ["planted 3–4 weeks apart", "planted 3 to 4 weeks apart"],
  ["every 2–4 seasons", "every 2 to 4 seasons"],
  ["the plausible range is 638–720 million", "the plausible range is 638 to 720 million"],
  ["Secondary cycles repeat steps 1–6 within", "Secondary cycles repeat steps 1 to 6 within"],
  ["often 1–2 pairs of wings", "often 1 or 2 pairs of wings"],
  ["(Week 1–2 of this course)", "(Weeks 1 and 2 of this course)"],
  ["again in Weeks 14–17.", "again in Weeks 14 to 17."],
  ["<strong>Weeks:</strong> 3–5", "<strong>Weeks:</strong> 3 to 5"],
  ["<strong>Weeks:</strong> 7–11", "<strong>Weeks:</strong> 7 to 11"],
  ["<strong>Weeks:</strong> 13–15", "<strong>Weeks:</strong> 13 to 15"],
  ["(Weeks 16–17)", "(Weeks 16 and 17)"],
  ["A 2022–24 farmer-participatory", "A 2022 to 2024 farmer-participatory"],
  ["on a 0–4 damage scale", "on a 0 to 4 damage scale"],
  ["<strong>1969–1972</strong>", "<strong>1969 to 1972</strong>"],
]);
