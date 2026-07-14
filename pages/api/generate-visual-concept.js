import { withApiAuth } from "@/lib/withAuth";
import { generateImage } from "@/lib/adapters/geminiAdapter";
import { analyzeGeneratedImage } from "@/lib/adapters/analyzeGeneration";

// Inpainting masks and base images can exceed Next's 1 MB default.
export const config = {
  api: {
    bodyParser: { sizeLimit: "8mb" },
  },
};

async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Only POST requests are allowed." });
  }

  const {
    prompt,
    mode = "composite",
    imageData,
    baseImageData,
    maskData,
  } = req.body || {};

  if (!prompt || typeof prompt !== "string") {
    return res
      .status(400)
      .json({ error: "A prompt describing the concept is required." });
  }

  const result = await generateImage({
    prompt,
    mode,
    imageData,
    baseImageData,
    maskData,
  });

  if (!result.ok) {
    return res.status(result.status || 500).json({ error: result.error });
  }

  // Post-generation analysis (fail-open: never blocks the image).
  const billOfInterventions = await analyzeGeneratedImage({
    prompt,
    imageBase64: result.imageBase64,
    mimeType: result.mimeType,
  });

  return res.status(200).json({
    imageBase64: result.imageBase64,
    mimeType: result.mimeType,
    billOfInterventions,
    provenance: {
      modelId: result.modelId,
      analysisModel: billOfInterventions?.analysisModel || null,
      generatedAt: new Date().toISOString(),
    },
  });
}

export default withApiAuth(handler);
