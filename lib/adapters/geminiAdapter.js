/**
 * Gemini image-generation adapter.
 *
 * This file is the ONLY place in the codebase that knows Gemini exists.
 * It implements the internal model adapter contract:
 *
 *   generateImage({ prompt, mode, imageData, baseImageData, maskData })
 *     -> { ok: true, imageBase64, mimeType, modelId }
 *     -> { ok: false, status, error }
 *
 * To swap providers, write a sibling adapter with the same signature
 * and change one import in pages/api/generate-visual-concept.js.
 */

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
const GEMINI_IMAGE_MODEL =
  process.env.GEMINI_IMAGE_MODEL || "gemini-2.0-flash-exp";
const GEMINI_IMAGE_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_IMAGE_MODEL}:generateContent`;

const CONCEPT_INSTRUCTION =
  "You help urban designers imagine inclusive, climate-adaptive play spaces. Keep existing surroundings recognizable while translating the instruction into a polished concept rendering.";

const parseDataUrl = (dataUrl = "") => {
  if (typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(.+?);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
};

const getInlineData = (part) => {
  if (!part) return null;
  const inlineData = part.inline_data || part.inlineData;
  if (!inlineData || typeof inlineData !== "object") return null;
  const mimeType = inlineData.mime_type || inlineData.mimeType || "";
  const data = inlineData.data;
  if (typeof data !== "string") return null;
  return { data, mimeType };
};

const pickImagePart = (candidate) => {
  if (!candidate?.content?.parts) return null;
  for (const part of candidate.content.parts) {
    const inlineData = getInlineData(part);
    if (inlineData && /^image\//.test(inlineData.mimeType)) {
      return inlineData;
    }
  }
  return null;
};

export const isConfigured = () => Boolean(GEMINI_API_KEY);

export async function generateImage({
  prompt,
  mode = "composite",
  imageData,
  baseImageData,
  maskData,
}) {
  if (!GEMINI_API_KEY) {
    return {
      ok: false,
      status: 500,
      error: "Image model API key is not configured on the server.",
    };
  }

  const parsedImage = imageData ? parseDataUrl(imageData) : null;
  const parsedBase = baseImageData ? parseDataUrl(baseImageData) : null;
  const parsedMask = maskData ? parseDataUrl(maskData) : null;

  if (mode === "composite" && !parsedImage) {
    return { ok: false, status: 400, error: "Composite mode requires imageData." };
  }
  if (mode === "inpainting" && (!parsedBase || !parsedMask)) {
    return {
      ok: false,
      status: 400,
      error: "Inpainting mode requires baseImageData and maskData.",
    };
  }

  const parts = [
    { text: `${CONCEPT_INSTRUCTION}\nInstruction: ${prompt.trim()}` },
  ];

  if (mode === "composite" && parsedImage) {
    parts.push({
      inlineData: { mimeType: parsedImage.mimeType, data: parsedImage.data },
    });
    parts.push({
      text: "Use this composite sketch as a reference and enhance it realistically.",
    });
  }

  if (mode === "inpainting" && parsedBase && parsedMask) {
    parts.push({
      inlineData: { mimeType: parsedBase.mimeType, data: parsedBase.data },
    });
    parts.push({
      inlineData: { mimeType: parsedMask.mimeType, data: parsedMask.data },
    });
    parts.push({
      text: "Respect the mask: white pixels mark the areas to modify. Leave black areas unchanged.",
    });
  }

  try {
    const response = await fetch(`${GEMINI_IMAGE_ENDPOINT}?key=${GEMINI_API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0.65,
          topP: 0.8,
          topK: 32,
          maxOutputTokens: 2048,
        },
      }),
    });

    if (!response.ok) {
      const errPayload = await response.json().catch(() => ({}));
      console.error("Image model error:", errPayload);
      return {
        ok: false,
        status: response.status,
        error: "The image model could not generate the concept image.",
      };
    }

    const data = await response.json();
    const candidate =
      data?.candidates?.find(
        (item) =>
          item?.finishReason === "STOP" || item?.finishReason === "MAX_TOKENS"
      ) || data?.candidates?.[0];

    const imagePart = pickImagePart(candidate);
    if (!imagePart) {
      console.error("Image model returned no image:", JSON.stringify(data).slice(0, 2000));
      return {
        ok: false,
        status: 502,
        error: "The image model did not return an image. Please try again.",
      };
    }

    return {
      ok: true,
      imageBase64: imagePart.data,
      mimeType: imagePart.mimeType || "image/png",
      modelId: GEMINI_IMAGE_MODEL,
    };
  } catch (error) {
    console.error("Image model request failed:", error);
    return {
      ok: false,
      status: 500,
      error: "Failed to generate the concept image.",
    };
  }
}
