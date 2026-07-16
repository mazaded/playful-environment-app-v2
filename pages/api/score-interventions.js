import { withApiAuth } from "@/lib/withAuth";

const AIRTABLE_API_KEY = process.env.AIRTABLE_API_KEY;
const AIRTABLE_BASE_ID = process.env.AIRTABLE_BASE_ID;
const AIRTABLE_TABLE_ID =
  process.env.AIRTABLE_TABLE_ID || process.env.AIRTABLE_TABLE_NAME;

const KEYWORD_FIELDS = (
  process.env.AIRTABLE_KEYWORD_FIELDS || "Keywords,keywords,Keyword,Tags,Focus"
)
  .split(",")
  .map((field) => field.trim())
  .filter(Boolean);

const LOCATION_FIELDS = (
  process.env.AIRTABLE_LOCATION_FIELDS || "Location,Region,Country"
)
  .split(",")
  .map((field) => field.trim())
  .filter(Boolean);

const NUMERIC_FIELDS = [
  ["cost", "Cost", "Average cost"],
  ["ease", "Ease"],
  ["effectiveness", "Effectiveness"],
];

const MAX_PAGES = 5; // up to 500 records

/**
 * FIX (matching brittleness): light stemming so "bioswales" matches
 * "bioswale", "planting" matches "plant", etc. Exact-token equality was
 * a major reason scores came back with zero matches.
 */
const stemToken = (token = "") => {
  let t = token;
  if (t.length > 4 && t.endsWith("ies")) return t.slice(0, -3) + "y";
  if (t.length > 4 && t.endsWith("ing")) t = t.slice(0, -3);
  else if (t.length > 3 && t.endsWith("es")) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith("s")) t = t.slice(0, -1);
  return t;
};

const normalizeTokens = (text = "") =>
  text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .map((token) => stemToken(token.trim()))
    .filter(Boolean);

const collectFieldTokens = (fields = {}, fieldNames = []) => {
  const tokens = new Set();
  fieldNames.forEach((key) => {
    const value = fields[key];
    if (!value) return;
    const entries = Array.isArray(value) ? value : [value];
    entries.forEach((entry) =>
      normalizeTokens(String(entry)).forEach((token) => tokens.add(token))
    );
  });
  return Array.from(tokens);
};

const extractScore = (fields = {}, candidates = []) => {
  for (const name of candidates) {
    const value = fields[name];
    const numericValue = Number(value);
    if (Number.isFinite(numericValue)) {
      return numericValue;
    }
  }
  return null;
};

/**
 * FIX (pagination): the old version fetched a single page of 100 records,
 * silently ignoring the rest of the library.
 */
const fetchAllRecords = async () => {
  const records = [];
  let offset;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const url = new URL(
      `https://api.airtable.com/v0/${AIRTABLE_BASE_ID}/${encodeURIComponent(
        AIRTABLE_TABLE_ID
      )}`
    );
    url.searchParams.set("pageSize", "100");
    if (offset) url.searchParams.set("offset", offset);

    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${AIRTABLE_API_KEY}` },
    });
    if (!response.ok) {
      const payload = await response.json().catch(() => ({}));
      const err = new Error("Airtable lookup failed");
      err.status = response.status;
      err.payload = payload;
      throw err;
    }
    const data = await response.json();
    records.push(...(data?.records || []));
    offset = data?.offset;
    if (!offset) break;
  }
  return records;
};

const gradeOf = (fields = {}) => {
  const value = fields.Confidence || fields.confidence;
  return typeof value === "string" && value.trim()
    ? value.trim().toUpperCase().slice(0, 1)
    : null;
};

const buildMatch = (record) => {
  const { fields = {} } = record;
  return {
    id: record.id,
    name: fields.Name || fields.Title || "Untitled intervention",
    cost: extractScore(fields, NUMERIC_FIELDS[0]),
    ease: extractScore(fields, NUMERIC_FIELDS[1]),
    effectiveness: extractScore(fields, NUMERIC_FIELDS[2]),
    confidence: gradeOf(fields),
  };
};

async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST requests are allowed." });
  }

  if (!AIRTABLE_API_KEY || !AIRTABLE_BASE_ID || !AIRTABLE_TABLE_ID) {
    return res.status(500).json({
      error:
        "Airtable credentials are missing. Please set AIRTABLE_API_KEY, AIRTABLE_BASE_ID, and AIRTABLE_TABLE_ID.",
    });
  }

  /**
   * FIX (structured input): accepts an optional `keywords` array — supplied
   * by the post-generation bill of interventions — in addition to free-text
   * `prompt`. Structured keywords match far more reliably than prose.
   */
  const { prompt = "", location = "", keywords = [] } = req.body || {};
  if (!prompt && !location && !keywords.length) {
    return res
      .status(400)
      .json({ error: "Prompt, keywords, or location context is required." });
  }

  const searchTokens = new Set(normalizeTokens(prompt));
  (Array.isArray(keywords) ? keywords : []).forEach((kw) =>
    normalizeTokens(String(kw)).forEach((token) => searchTokens.add(token))
  );
  const locationTokens = new Set(normalizeTokens(location));

  let records;
  try {
    records = await fetchAllRecords();
  } catch (error) {
    console.error("Airtable lookup failed:", error.payload || error);
    return res
      .status(error.status || 500)
      .json({ error: "Unable to fetch interventions from Airtable." });
  }

  try {
    const keywordMatches = [];
    records.forEach((record) => {
      const { fields = {} } = record;
      const recordKeywords = collectFieldTokens(fields, KEYWORD_FIELDS);
      if (!recordKeywords.length) return;
      const matchedKeywords = recordKeywords.filter((token) =>
        searchTokens.has(token)
      );
      if (!matchedKeywords.length) return;

      const recordLocations = collectFieldTokens(fields, LOCATION_FIELDS);
      const locationMatch =
        !locationTokens.size ||
        !recordLocations.length ||
        recordLocations.some((token) => locationTokens.has(token));

      keywordMatches.push({
        record,
        matchedKeywords,
        locationMatch,
      });
    });

    /**
     * FIX (over-strict location filter): previously a record tagged
     * "Kisumu" was silently discarded when the user typed "Manyatta B".
     * Now: prefer location-matched records, but if the location filter
     * would eliminate ALL keyword matches, fall back to keyword-only
     * matches and say so via `locationRelaxed`.
     */
    let selected = keywordMatches.filter((m) => m.locationMatch);
    let locationRelaxed = false;
    if (!selected.length && keywordMatches.length) {
      selected = keywordMatches;
      locationRelaxed = true;
    }

    const matches = selected.map(({ record, matchedKeywords }) => ({
      ...buildMatch(record),
      matchedKeywords,
    }));

    if (!matches.length) {
      return res.status(200).json({
        matches: 0,
        averages: null,
        items: [],
        locationRelaxed: false,
      });
    }

    const sum = matches.reduce(
      (acc, curr) => {
        if (Number.isFinite(curr.cost)) {
          acc.cost.total += curr.cost;
          acc.cost.count += 1;
        }
        if (Number.isFinite(curr.ease)) {
          acc.ease.total += curr.ease;
          acc.ease.count += 1;
        }
        if (Number.isFinite(curr.effectiveness)) {
          acc.effectiveness.total += curr.effectiveness;
          acc.effectiveness.count += 1;
        }
        return acc;
      },
      {
        cost: { total: 0, count: 0 },
        ease: { total: 0, count: 0 },
        effectiveness: { total: 0, count: 0 },
      }
    );

    const averageOf = ({ total, count }) =>
      count ? Number((total / count).toFixed(2)) : null;

    const grades = [...new Set(matches.map((m) => m.confidence).filter(Boolean))].sort();
    const confidence = grades.length
      ? grades.length === 1
        ? grades[0]
        : `${grades[0]}\u2013${grades[grades.length - 1]}`
      : null;

    return res.status(200).json({
      matches: matches.length,
      averages: {
        cost: averageOf(sum.cost),
        ease: averageOf(sum.ease),
        effectiveness: averageOf(sum.effectiveness),
      },
      items: matches,
      locationRelaxed,
      confidence,
    });
  } catch (error) {
    console.error("Score calculation failed:", error);
    return res.status(500).json({
      error: "Unable to score interventions. Check Airtable connectivity.",
    });
  }
}

export default withApiAuth(handler);
