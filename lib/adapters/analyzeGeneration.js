/**
 * Post-generation analysis: the "bill of interventions" (v1).
 *
 * After an image is generated, we ask an independent vision model to
 * report, in strict JSON, what interventions are actually visible.
 * This structured output is what lets the feasibility scorer match
 * against the intervention library reliably, instead of fuzzy-matching
 * free prose.
 *
 * Design rule: FAIL OPEN. Analysis must never block or delay showing
 * the generated image to a workshop participant. Any failure returns
 * null and the app carries on.
 */

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_CHAT_ENDPOINT =
  process.env.OPENAI_VISION_ENDPOINT || "https://api.openai.com/v1/chat/completions";
const ANALYSIS_MODEL = process.env.OPENAI_VISION_MODEL || "gpt-4o-mini";

const SYSTEM_PROMPT = [
  "You audit AI-generated landscape/urban design concept images for a participatory climate-adaptation tool.",
  "Given the generation prompt and the resulting image, report what is actually visible.",
  "Respond with ONLY a JSON object, no prose, no markdown fences, matching exactly:",
  '{"interventions":[{"name":"short name","keywords":["1-3 single-word search terms"],"rendered":true}],',
  '"unrequestedFeatures":["anything material added that the prompt did not ask for"],',
  '"vegetationNotes":"one short sentence on whether vegetation looks regionally plausible"}',
  "Use lowercase singular keywords (e.g. \"bioswale\", \"tree\", \"gabion\", \"papyrus\").",
  "Mark rendered:false for requested items you cannot see in the image.",
].join(" ");

export async function analyzeGeneratedImage({ prompt, imageBase64, mimeType }) {
  if (!OPENAI_API_KEY || !imageBase64) return null;

  try {
    const response = await fetch(OPENAI_CHAT_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: ANALYSIS_MODEL,
        temperature: 0,
        max_tokens: 400,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: [
              { type: "text", text: `Generation prompt was: ${prompt}` },
              {
                type: "image_url",
                image_url: {
                  url: `data:${mimeType || "image/png"};base64,${imageBase64}`,
                },
              },
            ],
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error(
        "Generation analysis failed:",
        await response.text().catch(() => "")
      );
      return null;
    }

    const data = await response.json();
    const raw = data?.choices?.[0]?.message?.content;
    const textOut = Array.isArray(raw)
      ? raw.map((p) => p.text).filter(Boolean).join(" ")
      : typeof raw === "string"
        ? raw
        : "";

    const cleaned = textOut.replace(/```json|```/g, "").trim();
    if (!cleaned) return null;

    const parsed = JSON.parse(cleaned);
    if (!parsed || !Array.isArray(parsed.interventions)) return null;

    return {
      interventions: parsed.interventions
        .filter((item) => item && typeof item.name === "string")
        .map((item) => ({
          name: item.name,
          keywords: Array.isArray(item.keywords)
            ? item.keywords.filter((k) => typeof k === "string")
            : [],
          rendered: item.rendered !== false,
        })),
      unrequestedFeatures: Array.isArray(parsed.unrequestedFeatures)
        ? parsed.unrequestedFeatures.filter((f) => typeof f === "string")
        : [],
      vegetationNotes:
        typeof parsed.vegetationNotes === "string" ? parsed.vegetationNotes : "",
      analysisModel: ANALYSIS_MODEL,
    };
  } catch (error) {
    console.error("Generation analysis exception:", error);
    return null;
  }
}
