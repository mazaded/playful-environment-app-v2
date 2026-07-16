import React, { useState, useRef, useEffect } from "react";
import { useRouter } from "next/router";
import exifr from "exifr";
import { withSessionSsr } from "@/lib/session";

const AUTO_DESCRIPTION_ENABLED =
  process.env.NEXT_PUBLIC_ENABLE_IMAGE_DESCRIPTION === "true";
const GEMINI_IMAGE_ENABLED =
  (process.env.NEXT_PUBLIC_ENABLE_GEMINI_IMAGE || "").toLowerCase() === "true";
const GEMINI_INPAINTING_ENABLED =
  (process.env.NEXT_PUBLIC_ENABLE_GEMINI_INPAINTING || "").toLowerCase() === "true";

const MAX_PREVIEW_DIMENSION = 1024;
const PREVIEW_QUALITY = 0.7;
const DEFAULT_BRUSH_COLOR = "#00c8ff";
const MAX_UNDO_STATES = 15;
const TOOL_OPTIONS = [
  { id: "brush", label: "Brush", icon: "🖌️" },
  { id: "eraser", label: "Eraser", icon: "🧽" },
  { id: "eyedropper", label: "Eyedropper", icon: "🎯" },
];

const LANGUAGE_STRINGS = {
  en: {
    step1: "Step 1: Upload an image",
    locationLabel: "Step 2: Confirm the location",
    describeStep:
      "Step 3: Describe space or place in image. What is it? What is in it?",
    describeVulnerability:
      "Step 3: Describe the vulnerable areas in the image. What is happening? Who is affected?",
    sketchNotes: "Step 4: Sketch notes (color + meaning)",
    scenarioQuestion: "Step 5: What are you describing?",
    includePlay: "Include play opportunities?",
    transformationAdaptation:
      "Step 6: How would you like to transform this place?",
    transformationVulnerability:
      "Step 6: Describe the vulnerability. How does it emerge?",
    uploadButton: "Choose a photo",
    languageToggleLabel: "Preferred language",
    englishLabel: "English",
    frenchLabel: "French",
    locationPlaceholder: "Town / city / country",
    autoDescPlaceholder: "e.g., describe the riverside plaza",
    sketchNotesPlaceholder: "e.g., Green arcs = papyrus reedbed",
    noGps: "No GPS metadata found; please type the location.",
    locationDetected: "Location detected; you can edit it below.",
    locationLookup: "Looking up the detected coordinates...",
    locationCleared: "Location cleared.",
    unableToDescribe: "We couldn't auto-describe this image.",
    analyzeImage: "Analyzing the image...",
    promptThinkingAdaptation: "Thinking of playful ideas...",
    promptThinkingVulnerability: "Analyzing the vulnerability...",
    promptError: "An error occurred. Please try again.",
    promptFail: "Failed to generate a prompt.",
    conceptReady: "Concept image ready.",
    conceptFail: "Failed to generate the concept image.",
    conceptUnable: "Gemini did not return an image. Please try again.",
    generationPrepFail: "Could not prepare the image for generation.",
    needSketch: "Add at least one sketch mark before generating.",
    needImagePrompt: "Please upload an image and generate the prompt first.",
    autoDescribeDismiss: "Description dismissed.",
    autoDescribeInserted: "Description inserted; feel free to edit.",
    readyToGenerate: "Ready to validate the concept image with Gemini.",
    noSketchTip: "No sketch yet—Gemini will rely on the photo and prompt. Add notes if you want to highlight areas.",
    needPhotoPrompt: "Upload a photo and generate the prompt to enable this button.",
    refineLabel: "Refine the AI image (describe the tweak)",
    refinePlaceholder: "e.g., add more papyrus around the play deck",
    unableSaveSession: "Could not download the session file.",
    uploadStatus: "Reading image...",
    autoDescribeDisabled: "",
    autoDescribeUse: "Use this description",
    autoDescribeDismissBtn: "Dismiss",
  },
  fr: {
    step1: "Étape 1 : Importez une image",
    locationLabel: "Étape 2 : Confirmez l'emplacement",
    describeStep:
      "Étape 3 : Décrivez l'espace ou le lieu dans l'image. Qu'y a-t-il?",
    describeVulnerability:
      "Étape 3 : Décrivez les zones vulnérables dans l'image. Que se passe-t-il ? Qui est touché ?",
    sketchNotes: "Étape 4 : Notes du croquis (couleur + signification)",
    scenarioQuestion: "Étape 5 : Que décrivez-vous ?",
    includePlay: "Inclure des possibilités de jeu ?",
    transformationAdaptation:
      "Étape 6 : Comment souhaitez-vous transformer ce lieu ?",
    transformationVulnerability:
      "Étape 6 : Décrivez la vulnérabilité. Comment apparaît-elle ?",
    uploadButton: "Choisir une photo",
    languageToggleLabel: "Langue préférée",
    englishLabel: "Anglais",
    frenchLabel: "Français",
    locationPlaceholder: "Ville / pays",
    autoDescPlaceholder: "ex. : décrire la place au bord de l'eau",
    sketchNotesPlaceholder: "ex. : arcs verts = roselières de papyrus",
    noGps: "Aucune donnée GPS; veuillez saisir le lieu.",
    locationDetected: "Lieu détecté ; vous pouvez le modifier ci-dessous.",
    locationLookup: "Recherche des coordonnées détectées...",
    locationCleared: "Lieu effacé.",
    unableToDescribe: "Impossible de décrire automatiquement cette image.",
    analyzeImage: "Analyse de l'image...",
    promptThinkingAdaptation: "Réflexion sur des idées ludiques...",
    promptThinkingVulnerability: "Analyse de la vulnérabilité...",
    promptError: "Une erreur s'est produite. Veuillez réessayer.",
    promptFail: "Échec de la génération de l'invite.",
    conceptReady: "Image concept prête.",
    conceptFail: "Échec de la génération de l'image conceptuelle.",
    conceptUnable: "Gemini n'a pas renvoyé d'image. Veuillez réessayer.",
    generationPrepFail: "Impossible de préparer l'image pour la génération.",
    needSketch: "Ajoutez au moins une note de croquis avant de générer.",
    needImagePrompt: "Veuillez d'abord importer une image et générer l'invite.",
    autoDescribeDismiss: "Description rejetée.",
    autoDescribeInserted: "Description insérée ; modifiez-la si nécessaire.",
    readyToGenerate: "Prêt à valider l'image conceptuelle avec Gemini.",
    noSketchTip: "Pas encore de croquis—Gemini s'appuiera sur la photo et l'invite. Ajoutez des notes pour mettre en évidence des zones.",
    needPhotoPrompt: "Importez une photo et générez l'invite pour activer ce bouton.",
    refineLabel: "Affiner l'image IA (décrivez l'ajustement)",
    refinePlaceholder: "ex. : ajouter plus de papyrus autour de la plateforme",
    unableSaveSession: "Impossible de télécharger le fichier de session.",
    uploadStatus: "Lecture de l'image...",
    autoDescribeDisabled: "",
    autoDescribeUse: "Utiliser cette description",
    autoDescribeDismissBtn: "Ignorer",
  },
};

const pickRandom = (items = []) => {
  if (!Array.isArray(items) || items.length === 0) return null;
  const index = Math.floor(Math.random() * items.length);
  return items[index];
};

const sampleItems = (items = [], count = 1) => {
  if (!Array.isArray(items) || items.length === 0 || count <= 0) return [];
  const pool = [...items];
  const result = [];
  const take = Math.min(count, pool.length);
  for (let i = 0; i < take; i += 1) {
    const index = Math.floor(Math.random() * pool.length);
    result.push(pool.splice(index, 1)[0]);
  }
  return result;
};

const hexToRgb = (hex = "") => {
  const sanitized = hex.replace("#", "");
  if (![3, 6].includes(sanitized.length)) {
    return { r: 0, g: 200, b: 255 };
  }
  const expanded =
    sanitized.length === 3
      ? sanitized
          .split("")
          .map((ch) => ch + ch)
          .join("")
      : sanitized;
  const intVal = parseInt(expanded, 16);
  return {
    r: (intVal >> 16) & 255,
    g: (intVal >> 8) & 255,
    b: intVal & 255,
  };
};

const rgbToHex = (r = 0, g = 0, b = 0) => {
  const toHex = (value) =>
    Math.max(0, Math.min(255, Math.round(value || 0)))
      .toString(16)
      .padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
};

const rgbaFromHex = (hex, alpha = 1) => {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

const LANGUAGE_RULES = [
  {
    code: "fr",
    label: "French",
    keywords: [" le ", " la ", " les ", " des ", " avec ", " pour ", " dans ", " une ", " un ", " sur ", " du ", " au "],
    diacritics: /[àâçéèêëîïôûùüÿœæ]/i,
  },
];

const LOCATION_HINTS = [
  {
    name: "antananarivo_madagascar",
    test: (location = "", coords) => {
      const locMatch = /antananarivo|madagascar/i.test(location);
      if (locMatch) return true;
      if (!coords) return false;
      const { latitude, longitude } = coords;
      return latitude <= -17 && latitude >= -20.5 && longitude >= 46 && longitude <= 49.5;
    },
    playHints: [
      "Use stepped papyrus reedbeds and bamboo play decks to slow runoff along wetland edges.",
      "Float play pods over seasonal pools, linking them with woven palm bridges for refuge play.",
      "Carve rain-garden amphitheaters with shade sails so families can gather above stormwater.",
      "Mix terraced food gardens with kid-friendly water channels to drain courtyards after storms.",
    ],
    resilienceHints: [
      "Install stepped bioswales and reed terraces to slow runoff entering the wetlands.",
      "Raise footpaths on porous laterite blocks so residents can cross flooded courtyards.",
      "Use bamboo pergolas with rain chains to direct water into cisterns.",
      "Plant deep-rooted vetiver belts to stabilize slopes and reduce erosion.",
    ],
    playSpecies: [
      "ravinala (traveler's palm)",
      "kily (tamarind) groves",
      "baobab saplings",
      "Madagascar periwinkle beds",
      "papyrus reed mattresses",
      "bamboo canopy tunnels",
    ],
    resilienceSpecies: [
      "vetiver grass belts",
      "ravinala windbreaks",
      "baobab saplings",
      "lemongrass swales",
      "native mangrove seedlings",
      "kily shade trees",
    ],
  },
  {
    name: "kisumu_kenya",
    test: (location = "", coords) => {
      const locMatch = /kisumu|lake victoria|kenya/i.test(location);
      if (locMatch) return true;
      if (!coords) return false;
      const { latitude, longitude } = coords;
      return latitude <= 0 && latitude >= -1.2 && longitude >= 34 && longitude <= 35.8;
    },
    playHints: [
      "Lay floating play rafts tied to papyrus islands so kids can explore safer wetland zones.",
      "Build permeable play plazas that drain into rain gardens before water reaches Lake Victoria.",
      "Create raised mangrove boardwalk loops with shade hammocks for caregivers.",
      "Add colorful rainwater slides that channel overflow into reed-filtered splash basins.",
    ],
    resilienceHints: [
      "Build permeable stone check dams that bleed flood pulses back into reedbeds.",
      "Restore papyrus berms with mangrove seedlings to buffer waves.",
      "Channel runoff into terraced rain gardens with overflow basins before it reaches Lake Victoria.",
      "Suspend footbridges on sisal ropes to keep market routes above seasonal water.",
    ],
    playSpecies: ["papyrus", "raffia palm", "African fan palm", "mangrove seedlings", "water lettuce", "sisal ropes", "native reeds"],
    resilienceSpecies: ["papyrus", "mangrove seedlings", "raffia palm", "sisal", "native reeds", "water hyacinth control mats"],
  },
];

const detectLanguage = (text = "") => {
  const normalized = ` ${text.toLowerCase()} `;
  return (
    LANGUAGE_RULES.find(({ keywords = [], diacritics }) => {
      let hits = 0;
      keywords.forEach((kw) => {
        if (normalized.includes(kw)) hits += 1;
      });
      if (diacritics && diacritics.test(text)) hits += 2;
      return hits >= 2;
    }) || null
  );
};

const findHint = (location, coords) =>
  LOCATION_HINTS.find(({ test }) => test(location, coords)) || null;

const createPreview = (dataUrl) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      const scale = Math.min(1, MAX_PREVIEW_DIMENSION / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/jpeg", PREVIEW_QUALITY));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

// Masks must stay binary black/white, so downscale as PNG (no JPEG
// artifacts) with smoothing off. Full-resolution masks were exceeding
// the API body-size limit on large phone photos.
const createMaskPreview = (dataUrl) =>
  new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { width, height } = img;
      const scale = Math.min(1, MAX_PREVIEW_DIMENSION / Math.max(width, height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL("image/png"));
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });

const SCORE_ICONS = {
  affordability: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="5" /><path d="M8 6v4M6.5 8h3" /><circle cx="15" cy="15" r="5" /><path d="M15 13v4M13.5 15h3" /></svg>
  ),
  ease: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 0 0 5.4-5.4l-2.7 2.7-2-2 2.7-2.7z" /></svg>
  ),
  effectiveness: (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l7 3v5c0 4.4-3 8.4-7 10-4-1.6-7-5.6-7-10V6l7-3z" /><path d="M9 12l2 2 4-4" /></svg>
  ),
};

// Bands on the 1–5 scale: <2.5 Challenging, <3.5 Moderate, else Favourable.
// All three dimensions read "higher is better": Cost is displayed as
// Affordability (6 − cost) so the vocabulary works across the board.
const bandFor = (value, lang) => {
  if (!Number.isFinite(value)) return { word: "\u2013", cls: "text-gray-400" };
  if (value >= 3.5)
    return { word: lang === "fr" ? "Favorable" : "Favourable", cls: "text-emerald-700" };
  if (value >= 2.5)
    return { word: lang === "fr" ? "Mod\u00e9r\u00e9" : "Moderate", cls: "text-amber-600" };
  return { word: lang === "fr" ? "Exigeant" : "Challenging", cls: "text-rose-600" };
};

const fmtChip = (v) => (Number.isFinite(v) ? String(Math.round(v * 10) / 10) : "\u2013");

function FeasibilityChips({ summary, lang = "en", contextLabel }) {
  if (!summary?.averages) return null;
  const { averages, matches, locationRelaxed, confidence } = summary;
  const affordability = Number.isFinite(averages.cost) ? 6 - averages.cost : null;
  const chips = [
    { key: "affordability", value: affordability, label: lang === "fr" ? "Abordabilit\u00e9" : "Affordability" },
    { key: "ease", value: averages.ease, label: lang === "fr" ? "Facilit\u00e9" : "Ease of building" },
    { key: "effectiveness", value: averages.effectiveness, label: lang === "fr" ? "Efficacit\u00e9" : "Effectiveness" },
  ];
  return (
    <div className="mt-2">
      <p className="text-sm font-semibold text-gray-800">
        {lang === "fr" ? "Faisabilit\u00e9" : "Feasibility"}
        {confidence ? (
          <span className="ml-2 rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
            {lang === "fr" ? "Niveau" : "Grade"} {confidence}
          </span>
        ) : null}
        {contextLabel ? (
          <span className="ml-2 text-xs font-normal text-gray-500">{contextLabel}</span>
        ) : null}
      </p>
      <div className="mt-2 flex gap-2">
        {chips.map(({ key, value, label }) => {
          const band = bandFor(value, lang);
          return (
            <div key={key} className="flex-1 rounded-lg bg-gray-50 px-2 py-3 text-center">
              <div className={`mx-auto flex justify-center ${band.cls}`}>{SCORE_ICONS[key]}</div>
              <p className={`mt-1 text-base font-semibold leading-tight ${band.cls}`}>{band.word}</p>
              <p className="mt-0.5 text-xs text-gray-500">
                {label} {fmtChip(value)}/5
              </p>
            </div>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-gray-500">
        {lang === "fr"
          ? `${matches} intervention(s) correspondante(s)`
          : `Matched ${matches} intervention${matches === 1 ? "" : "s"}`}
        {locationRelaxed
          ? lang === "fr"
            ? " (au-del\u00e0 du filtre de lieu)"
            : " (matched beyond your location filter)"
          : ""}
        {" \u00b7 "}
        {lang === "fr"
          ? "un point de d\u00e9part pour la discussion, pas un verdict"
          : "a conversation starter, not a verdict"}
      </p>
    </div>
  );
}

export default function PlayfulEnvironmentDesigner({ user }) {
  const router = useRouter();
  const canvasRef = useRef(null);
  const imageRef = useRef(null);
  const fileInputRef = useRef(null);
  const drawingState = useRef({ active: false, lastX: 0, lastY: 0 });
  const undoStackRef = useRef([]);

  const [imageSrc, setImageSrc] = useState("");
  const [spaceDescription, setSpaceDescription] = useState("");
  const [transformation, setTransformation] = useState("");
  const [scenarioType, setScenarioType] = useState("adaptation");
  const [includePlay, setIncludePlay] = useState(true);
  const [location, setLocation] = useState("");
  const [locationStatus, setLocationStatus] = useState("");
  const [detectedCoordinates, setDetectedCoordinates] = useState(null);
  const [drawingNotes, setDrawingNotes] = useState("");
  const [autoDescription, setAutoDescription] = useState("");
  const [autoDescriptionStatus, setAutoDescriptionStatus] = useState("");
  const [imagePrompt, setImagePrompt] = useState("");
  const [promptWarning, setPromptWarning] = useState("");
  const [response, setResponse] = useState("");
  const [scoreSummary, setScoreSummary] = useState(null);
  const [scoreStatus, setScoreStatus] = useState("");
  const [interventionBill, setInterventionBill] = useState(null);
  const [imageGenerationStatus, setImageGenerationStatus] = useState("");
  const [generatedImage, setGeneratedImage] = useState(null);
  const [conceptSourceImage, setConceptSourceImage] = useState(null);
  const [sketchComposite, setSketchComposite] = useState(null);
  const [refinePrompt, setRefinePrompt] = useState("");
  const [refinementLog, setRefinementLog] = useState([]);
  const [tool, setTool] = useState("brush");
  const [brushColor, setBrushColor] = useState(DEFAULT_BRUSH_COLOR);
  const [brushOpacity, setBrushOpacity] = useState(0.6);
  const [brushSize, setBrushSize] = useState(18);
  const [hasSketch, setHasSketch] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const [preferredLanguage, setPreferredLanguage] = useState("en");
  const [diversityHintMadagascar, setDiversityHintMadagascar] = useState(true);

  const condenseText = (text = "", wordLimit = 110) => {
    const words = text.trim().split(/\s+/);
    if (!text.trim() || words.length <= wordLimit) return text.trim();
    return words.slice(0, wordLimit).join(" ");
  };

  // FIX: averages from the scorer can legitimately be null (e.g. an
  // Airtable column left blank). Calling .toFixed() on null crashed the
  // whole page — this was one root cause of "the score wouldn't work".
  const fmtScore = (value) => (Number.isFinite(value) ? value.toFixed(1) : "–");

  const getCanvasContext = () => {
    if (!canvasRef.current) return null;
    return canvasRef.current.getContext("2d");
  };

  const getCanvasCoords = (event) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (event.clientX - rect.left) * scaleX,
      y: (event.clientY - rect.top) * scaleY,
    };
  };

  const canvasHasInk = () => {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const ctx = getCanvasContext();
    if (!ctx) return false;
    const { width, height } = canvas;
    if (!width || !height) return false;
    try {
      const { data } = ctx.getImageData(0, 0, width, height);
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 0) return true;
      }
      return false;
    } catch (error) {
      console.error("Canvas read failed:", error);
      return false;
    }
  };

  const clearCanvasLayer = () => {
    const canvas = canvasRef.current;
    if (canvas) {
      const ctx = getCanvasContext();
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
    }
    undoStackRef.current = [];
    setCanUndo(false);
    setHasSketch(false);
  };

  const saveCanvasState = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const snapshot = canvas.toDataURL("image/png");
    undoStackRef.current.push(snapshot);
    if (undoStackRef.current.length > MAX_UNDO_STATES) {
      undoStackRef.current.shift();
    }
    setCanUndo(undoStackRef.current.length > 0);
  };

  const restoreCanvasState = (snapshot) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = getCanvasContext();
    if (!ctx) return;
    if (!snapshot) {
      clearCanvasLayer();
      return;
    }
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      setHasSketch(canvasHasInk());
    };
    img.src = snapshot;
  };

  const handleUndoSketch = () => {
    if (!canvasRef.current) return;
    if (undoStackRef.current.length === 0) {
      clearCanvasLayer();
      return;
    }
    const snapshot = undoStackRef.current.pop();
    restoreCanvasState(snapshot);
    setCanUndo(undoStackRef.current.length > 0);
  };

  const handleClearSketch = () => {
    clearCanvasLayer();
  };

  const handlePointerDown = (event) => {
    if (!imageSrc || !canvasRef.current) return;
    event.preventDefault();
    const coords = getCanvasCoords(event);
    if (!coords) return;
    const ctx = getCanvasContext();
    if (!ctx) return;

    if (tool === "eyedropper") {
      const pixel = ctx
        .getImageData(Math.floor(coords.x), Math.floor(coords.y), 1, 1)
        .data;
      if (pixel[3] > 0) {
        setBrushColor(rgbToHex(pixel[0], pixel[1], pixel[2]));
        const sampledOpacity = Number((pixel[3] / 255).toFixed(2));
        setBrushOpacity(sampledOpacity > 0 ? sampledOpacity : brushOpacity);
        setTool("brush");
      }
      return;
    }

    saveCanvasState();
    drawingState.current = { active: true, lastX: coords.x, lastY: coords.y };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.lineWidth = brushSize;
    ctx.strokeStyle = rgbaFromHex(brushColor, brushOpacity);
    ctx.globalCompositeOperation =
      tool === "eraser" ? "destination-out" : "source-over";
    ctx.beginPath();
    ctx.moveTo(coords.x, coords.y);
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
  };

  const handlePointerMove = (event) => {
    if (!drawingState.current.active) return;
    event.preventDefault();
    const coords = getCanvasCoords(event);
    if (!coords) return;
    const ctx = getCanvasContext();
    if (!ctx) return;
    ctx.lineTo(coords.x, coords.y);
    ctx.stroke();
    drawingState.current.lastX = coords.x;
    drawingState.current.lastY = coords.y;
  };

  const endStroke = () => {
    if (!drawingState.current.active) return;
    drawingState.current.active = false;
    const ctx = getCanvasContext();
    if (ctx) {
      ctx.closePath();
      ctx.globalCompositeOperation = "source-over";
    }
    setHasSketch(canvasHasInk());
  };

  const handlePointerUp = () => endStroke();
  const handlePointerLeave = () => endStroke();
  const handlePointerCancel = () => endStroke();

  const buildGeminiPrompt = () => {
    const baseTag = scenarioType === "adaptation"
      ? includePlay
        ? "[Playful adaptation]"
        : "[Non-play resilience]"
      : "[Vulnerability assessment]";

    const locationSnippet = location
      ? `Context: ${location}.`
      : detectedCoordinates
        ? `Context: ${detectedCoordinates.latitude.toFixed(4)}, ${detectedCoordinates.longitude.toFixed(4)}.`
        : "";

    const hint = scenarioType === "adaptation"
      ? findHint(location, detectedCoordinates)
      : null;
    const hintPool = hint
      ? includePlay
        ? hint.playHints
        : hint.resilienceHints
      : null;
    const speciesPool = hint
      ? includePlay
        ? hint.playSpecies
        : hint.resilienceSpecies || hint.playSpecies
      : null;
    const hintSentence = hintPool?.length ? pickRandom(hintPool) : "";
    const hintSnippet = hintSentence ? `Local cues: ${hintSentence}` : "";
    const speciesList = speciesPool?.length ? sampleItems(speciesPool, 2) : [];
    const speciesSnippet = speciesList.length
      ? `Species: ${speciesList.join(", ")}.`
      : "";

    const sketchSnippet = drawingNotes.trim()
      ? `Sketch notes: ${drawingNotes.trim()}.`
      : "";

    const userSnippet = imagePrompt.trim()
      ? `User description: ${condenseText(imagePrompt, 80)}.`
      : "";

    const focusSnippet = scenarioType === "adaptation"
      ? includePlay
        ? "Instruction: show climate-smart play adaptations with natural materials."
        : "Instruction: show low-impact climate adaptations; no play equipment."
      : includePlay
        ? "Instruction: describe vulnerability impacts on play only; no solutions."
        : "Instruction: describe vulnerability impacts on daily use only; no solutions.";
    const avoidanceSnippet =
      "Avoid shade structures, boardwalks, paths, and play equipment like slides unless explicitly requested in Step 6 or refinements.";

    const languageRule = preferredLanguage === "en"
      ? detectLanguage(`${spaceDescription} ${transformation}`)
      : { label: "French" };
  const languageSnippet =
    preferredLanguage === "fr"
      ? "Respond in French."
      : languageRule
        ? `Respond in ${languageRule.label}.`
        : "";
  const madagascarMatch =
    /madagascar|antananarivo/i.test(location) ||
    (detectedCoordinates &&
      detectedCoordinates.latitude <= -17 &&
      detectedCoordinates.latitude >= -20.5 &&
      detectedCoordinates.longitude >= 46 &&
      detectedCoordinates.longitude <= 49.5);
  const peopleRegex = /(people|families|kids|children|crowd|person|boy|girl|woman|man)/i;
  const peopleRequested =
    peopleRegex.test(spaceDescription || "") ||
    peopleRegex.test(transformation || "") ||
    peopleRegex.test(drawingNotes || "");
  const diversitySnippet =
    madagascarMatch && diversityHintMadagascar && peopleRequested
      ? " Depict a mix of local families with varied skin tones; avoid stereotypes."
      : "";

    return [
      baseTag,
      locationSnippet,
      userSnippet,
      sketchSnippet,
      hintSnippet,
      speciesSnippet,
      focusSnippet,
      languageSnippet,
      avoidanceSnippet,
      diversitySnippet,
    ]
      .filter(Boolean)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
  };

  useEffect(() => {
    if (!imageSrc || !canvasRef.current || !imageRef.current) return;
    const canvas = canvasRef.current;
    const base = imageRef.current;
    canvas.width = base.clientWidth;
    canvas.height = base.clientHeight;
  }, [imageSrc]);

  // FIX: scoring logic extracted into a reusable function so it can run
  // both when the text prompt is drafted (early feedback) AND after the
  // final image is generated (the moment the score was always meant for).
  // Previously it only ran on prompt changes and never re-ran post-image.
  const runInterventionScore = async ({
    promptText = "",
    keywords = [],
    signal,
  } = {}) => {
    if (!promptText.trim() && !keywords.length) return;
    try {
      setScoreStatus("Scoring interventions...");
      const res = await fetch("/api/score-interventions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location, prompt: promptText, keywords }),
        signal,
      });

      if (!res.ok) {
        setScoreStatus("Unable to score interventions.");
        setScoreSummary(null);
        return;
      }

      const data = await res.json();
      if (!data.matches || !data.averages) {
        setScoreStatus("No matching interventions found.");
        setScoreSummary(null);
        return;
      }

      setScoreStatus("");
      setScoreSummary(data);
    } catch (error) {
      if (error.name !== "AbortError") {
        console.error("Score lookup failed:", error);
        setScoreStatus("Unable to score interventions.");
        setScoreSummary(null);
      }
    }
  };

  useEffect(() => {
    if (!imagePrompt.trim() || !GEMINI_IMAGE_ENABLED) {
      setScoreSummary(null);
      setScoreStatus("");
      return;
    }

    const controller = new AbortController();
    runInterventionScore({
      promptText: imagePrompt,
      signal: controller.signal,
    });
    return () => controller.abort();
  }, [imagePrompt, location]);

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;

    clearCanvasLayer();
    setGeneratedImage(null);
    setConceptSourceImage(null);
    setImageSrc("");
    setLocationStatus(text.uploadStatus);
    setLocation("");
    setDetectedCoordinates(null);
    setAutoDescription("");
    setAutoDescriptionStatus("");
    setRefinementLog([]);
    setSketchComposite(null);
    setInterventionBill(null);

    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result;
      setImageSrc(result);
      if (AUTO_DESCRIPTION_ENABLED && typeof result === "string") {
        generateImageDescription(result);
      }
    };
    reader.readAsDataURL(file);

    try {
      const gps = await exifr.gps(file);
      if (gps?.latitude && gps?.longitude) {
        const latitude = Number(gps.latitude);
        const longitude = Number(gps.longitude);
        setDetectedCoordinates({ latitude, longitude });
        setLocationStatus("Looking up the detected coordinates...");

        const params = new URLSearchParams({ lat: `${latitude}`, lon: `${longitude}` });
        const res = await fetch(`/api/reverse-geocode?${params.toString()}`);
        if (res.ok) {
          const data = await res.json();
          if (data.displayName) {
            setLocation(data.displayName);
        setLocationStatus(text.locationDetected);
          } else {
            setLocationStatus(preferredLanguage === "fr"
              ? "Coordonnées trouvées, mais impossible de les associer à un lieu. Veuillez saisir manuellement."
              : "Coordinates found, but we couldn't map them to a place. Please type it manually.");
          }
        } else {
          setLocationStatus(preferredLanguage === "fr"
            ? "Échec du géocodage inversé. Veuillez saisir le lieu.": "Reverse geocoding failed. Please type the location manually.");
        }
      } else {
        setLocationStatus(text.noGps);
      }
    } catch (error) {
      console.error("EXIF read failed:", error);
      setLocationStatus(preferredLanguage === "fr"
        ? "Impossible de lire les données GPS ; veuillez saisir le lieu."
        : "We couldn't read GPS data; please type the location.");
    }
  };

  const generateImageDescription = async (dataUrl) => {
    setAutoDescriptionStatus(text.analyzeImage);
    try {
      const preview = await createPreview(dataUrl);
      const res = await fetch("/api/describe-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ imageData: preview, language: preferredLanguage }),
      });
      // Parse defensively: an error response may be HTML, not JSON,
      // which would otherwise throw a SyntaxError and hide the real cause.
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.description) {
        setAutoDescription(data.description);
        setAutoDescriptionStatus(preferredLanguage === "fr"
          ? "Description suggérée prête. Vous pouvez l'utiliser ou la modifier."
          : "Suggested description ready. You can use or edit it.");
      } else {
        setAutoDescriptionStatus(text.unableToDescribe);
      }
    } catch (error) {
      console.error("Auto description failed:", error);
      setAutoDescriptionStatus(text.unableToDescribe);
    }
  };

  const handlePromptSubmit = async () => {
    const thinkingMessage = scenarioType === "adaptation"
      ? text.promptThinkingAdaptation
      : text.promptThinkingVulnerability;
    setResponse(thinkingMessage);
    setImagePrompt("");
    setPromptWarning("");

    const baseTag = scenarioType === "adaptation"
      ? includePlay
        ? `[Playful adaptation]`
        : `[Non-play resilience]`
      : `[Vulnerability assessment]`;

    const locationContext = location
      ? `Location: ${location}. `
      : detectedCoordinates
        ? `Coordinates: ${detectedCoordinates.latitude.toFixed(4)}, ${detectedCoordinates.longitude.toFixed(4)}. `
        : "";

    const hint = scenarioType === "adaptation"
      ? findHint(location, detectedCoordinates)
      : null;
    const hintContext = hint?.hint ? ` Climate adaptation hint: ${hint.hint}` : "";
    const speciesContext = hint?.species?.length
      ? ` Native species ideas: ${hint.species.slice(0, 2).join(", ")}.`
      : "";

    const languageInstruction = preferredLanguage === "fr"
      ? " Respond in French."
      : (() => {
          const rule = detectLanguage(`${spaceDescription} ${transformation}`);
          return rule ? ` Respond in ${rule.label}.` : "";
        })();
    const sketchContext = drawingNotes.trim() ? ` Sketch notes: ${drawingNotes.trim()}.` : "";

    const scenarioDetailFallback = scenarioType === "adaptation"
      ? includePlay
        ? "inclusive, nature-based play elements that support local families"
        : "climate-adaptive measures that support community resilience"
      : includePlay
        ? "the climate vulnerability currently affecting play"
        : "the climate vulnerability affecting daily use";

    const scenarioDetail = transformation.trim() || scenarioDetailFallback;
    const mentionsRemoval = /(remove|take\s?away|no longer|get rid of)/i.test(transformation);
    const imageSubject = spaceDescription.trim() || "the place shown in the image";

    const mainInstruction = scenarioType === "adaptation"
      ? `Using the provided image of ${imageSubject}, please ${mentionsRemoval ? "address" : "add"} ${scenarioDetail} in the scene. Ensure the proposal respects the existing surroundings in the image.`
      : `Using the provided image of ${imageSubject}, describe the vulnerability (${scenarioDetail}) as it appears in the scene. Ensure the description references the existing surroundings and highlights who is affected.`;

    const focusContext = scenarioType === "adaptation"
      ? includePlay
        ? " Describe nature-based flood/heat measures with playful touches."
        : " Describe nature-based flood/heat measures only."
      : includePlay
        ? " Describe the vulnerability, who it affects, and how it disrupts play. Do not propose interventions."
        : " Describe the vulnerability, who it affects, and how it impacts everyday use. Do not propose interventions.";

    const fullPrompt = `${baseTag} ${locationContext}${mainInstruction}${sketchContext}${hintContext}${speciesContext}${focusContext}${languageInstruction}`;

    try {
      const res = await fetch("/api/generate-play-prompt", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: fullPrompt, language: preferredLanguage }),
      });
      const data = await res.json();
      if (res.ok && data.output) {
        setResponse(data.output);
        setImagePrompt(data.output);
      } else {
        setResponse(data.error || text.promptFail);
      }
    } catch (error) {
      console.error("Prompt generation failed:", error);
      setResponse(text.promptError);
    }
  };

  const requestConceptImage = async ({
    promptText,
    compositeDataUrl,
    baseDataUrl,
    maskData,
    useInpainting,
    sketchProvided = true,
  }) => {
    setImageGenerationStatus(
      sketchProvided
        ? text.conceptReady
        : `${text.conceptReady} (${preferredLanguage === "fr" ? "sans croquis" : "no sketch guidance"})`
    );
    setGeneratedImage(null);

    try {
      let payload;
      if (useInpainting) {
        const basePreview = await createPreview(baseDataUrl);
        const maskPreview = await createMaskPreview(maskData);
        payload = {
          prompt: promptText,
          mode: "inpainting",
          baseImageData: basePreview,
          maskData: maskPreview,
        };
      } else {
        const preview = await createPreview(compositeDataUrl);
        payload = {
          prompt: promptText,
          mode: "composite",
          imageData: preview,
        };
      }

      const res = await fetch("/api/generate-visual-concept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (res.ok && data.imageBase64) {
        const src = `data:${data.mimeType || "image/png"};base64,${data.imageBase64}`;
        setGeneratedImage({ src, mimeType: data.mimeType || "image/png" });
        if (!useInpainting) setConceptSourceImage(src);
        setImageGenerationStatus(text.conceptReady);

        // FIX: the feasibility score now runs AFTER the final image is
        // generated, using the structured bill of interventions returned
        // by the server (what was actually rendered), which matches the
        // Airtable library far more reliably than free prose.
        setInterventionBill(data.billOfInterventions || null);
        const billKeywords =
          data.billOfInterventions?.interventions
            ?.filter((item) => item.rendered !== false)
            .flatMap((item) => [
              ...(item.keywords || []),
              ...(item.name ? [item.name] : []),
            ])
            .filter(Boolean) || [];
        runInterventionScore({ promptText, keywords: billKeywords });
      } else {
        setImageGenerationStatus(data.error || text.conceptFail);
      }
    } catch (error) {
      console.error("Concept image generation failed:", error);
      setImageGenerationStatus(text.conceptFail);
    }
  };

  const handleGenerateImage = async () => {
    if (!GEMINI_IMAGE_ENABLED) return;
    if (!canvasRef.current || !imageRef.current || !imagePrompt.trim()) {
      setImageGenerationStatus(text.needImagePrompt);
      return;
    }

    const geminiPrompt = buildGeminiPrompt();
    if (!geminiPrompt) {
      setImageGenerationStatus("Prompt is empty. Please describe the scene first.");
      return;
    }
    setRefinementLog([]);

    try {
      const canUseInpainting = GEMINI_INPAINTING_ENABLED && hasSketch;
      if (canUseInpainting) {
        const baseCanvas = document.createElement("canvas");
        const baseImage = imageRef.current;
        baseCanvas.width = baseImage.naturalWidth || baseImage.width;
        baseCanvas.height = baseImage.naturalHeight || baseImage.height;
        const baseCtx = baseCanvas.getContext("2d");
        baseCtx.drawImage(baseImage, 0, 0, baseCanvas.width, baseCanvas.height);
        const baseData = baseCanvas.toDataURL("image/png");

        const maskCanvas = document.createElement("canvas");
        maskCanvas.width = baseCanvas.width;
        maskCanvas.height = baseCanvas.height;
        const maskCtx = maskCanvas.getContext("2d");
        maskCtx.fillStyle = "black";
        maskCtx.fillRect(0, 0, maskCanvas.width, maskCanvas.height);
        maskCtx.drawImage(canvasRef.current, 0, 0, maskCanvas.width, maskCanvas.height);
        const imgData = maskCtx.getImageData(0, 0, maskCanvas.width, maskCanvas.height);
        const { data } = imgData;
        for (let i = 0; i < data.length; i += 4) {
          const alpha = data[i + 3];
          if (alpha > 0) {
            data[i] = 255;
            data[i + 1] = 255;
            data[i + 2] = 255;
            data[i + 3] = 255;
          } else {
            data[i] = 0;
            data[i + 1] = 0;
            data[i + 2] = 0;
            data[i + 3] = 255;
          }
        }
        maskCtx.putImageData(imgData, 0, 0);
        const maskData = maskCanvas.toDataURL("image/png");

        await requestConceptImage({
          promptText: geminiPrompt,
          baseDataUrl: baseData,
          maskData,
          useInpainting: true,
          sketchProvided: true,
        });
      } else {
        const compositeCanvas = document.createElement("canvas");
        const baseImage = imageRef.current;
        compositeCanvas.width = baseImage.naturalWidth || baseImage.width;
        compositeCanvas.height = baseImage.naturalHeight || baseImage.height;
        const compositeCtx = compositeCanvas.getContext("2d");
        compositeCtx.drawImage(baseImage, 0, 0, compositeCanvas.width, compositeCanvas.height);
        compositeCtx.drawImage(canvasRef.current, 0, 0, compositeCanvas.width, compositeCanvas.height);
        const compositeData = compositeCanvas.toDataURL("image/png");

        setConceptSourceImage(compositeData);
        setSketchComposite(compositeData);
        await requestConceptImage({
          promptText: geminiPrompt,
          compositeDataUrl: compositeData,
          useInpainting: false,
          sketchProvided: hasSketch,
        });
      }
    } catch (error) {
      console.error("Prepare image failed:", error);
      setImageGenerationStatus(text.generationPrepFail);
    }
  };

  const handleRefinement = async () => {
    if (!conceptSourceImage || !refinePrompt.trim()) return;
    const promptText = refinePrompt.trim();
    await requestConceptImage({
      promptText,
      compositeDataUrl: conceptSourceImage,
      useInpainting: false,
      sketchProvided: true,
    });
    setSketchComposite(conceptSourceImage);
    setRefinementLog((prev) => [
      ...prev,
      {
        prompt: promptText,
        timestamp: new Date().toISOString(),
      },
    ]);
    setRefinePrompt("");
  };

  const handleLogout = async () => {
    try {
      await fetch("/api/logout", { method: "POST" });
    } catch (error) {
      console.error("Logout failed:", error);
    } finally {
      router.replace("/login");
    }
  };

  const handleDownloadSession = () => {
    if (!generatedImage) {
      setImageGenerationStatus(preferredLanguage === "fr"
        ? "Générez une image avant de télécharger la session."
        : "Generate an image before downloading the session.");
      return;
    }

    try {
      const exportedAt = new Date();
      const dateLabel = exportedAt.toLocaleDateString();
      const timeLabel = exportedAt.toLocaleTimeString();
      const timestampLabel = exportedAt.toISOString();
      const locationLabel = location || (detectedCoordinates ? "Detected via GPS" : "Not provided");
      const latitudeLabel = detectedCoordinates ? detectedCoordinates.latitude.toFixed(4) : "";
      const longitudeLabel = detectedCoordinates ? detectedCoordinates.longitude.toFixed(4) : "";
      const refinementSummary = refinementLog.length
        ? refinementLog
            .map(
              ({ prompt, timestamp }, index) =>
                `${index + 1}. ${new Date(timestamp).toLocaleString()} — ${prompt}`
            )
            .join(" | ")
        : "None";
      const scoreText =
        scoreSummary && scoreSummary.averages
          ? `Matches: ${scoreSummary.matches}; Affordability ${fmtScore(
              Number.isFinite(scoreSummary.averages.cost)
                ? 6 - scoreSummary.averages.cost
                : null
            )}/5; Ease ${fmtScore(scoreSummary.averages.ease)}/5; Effectiveness ${fmtScore(
              scoreSummary.averages.effectiveness
            )}/5; Confidence ${scoreSummary.confidence || "n/a"}; Note: a conversation starter, not a verdict`
          : "Not available";
      const billText = interventionBill?.interventions?.length
        ? interventionBill.interventions
            .map(
              (item) =>
                `${item.name}${item.rendered === false ? " (not visible)" : ""}`
            )
            .join("; ") +
          (interventionBill.unrequestedFeatures?.length
            ? ` | Unrequested: ${interventionBill.unrequestedFeatures.join("; ")}`
            : "")
        : "Not available";

      const dataFields = [
        { field: "Space description", value: spaceDescription || "Not provided" },
        { field: "Transformation", value: transformation || "Not provided" },
        { field: "Sketch notes", value: drawingNotes || "Not provided" },
        { field: "Scenario type", value: scenarioType },
        { field: "Include play", value: includePlay ? "Yes" : "No" },
        { field: "Generated prompt", value: imagePrompt || "Not generated" },
        { field: "Auto description", value: autoDescription || "Not requested" },
        { field: "Score summary", value: scoreText },
        { field: "Bill of interventions", value: billText },
        { field: "Image status", value: imageGenerationStatus || "Not started" },
        { field: "Generated image (data URL)", value: generatedImage?.src || "Not available" },
      ];

      const headers = [
        "Field",
        "Value",
        "Location",
        "Latitude",
        "Longitude",
        "Date",
        "Timestamp",
        "Local Time",
        "Refinement log",
      ];
      const csvRows = [headers];
      dataFields.forEach(({ field, value }) => {
        csvRows.push([
          field,
          value,
          locationLabel,
          latitudeLabel,
          longitudeLabel,
          dateLabel,
          timestampLabel,
          timeLabel,
          refinementSummary,
        ]);
      });
      const csvContent = csvRows
        .map((row) =>
          row
            .map((cell) => {
              const str = String(cell ?? "");
              if (/[,"\n]/.test(str)) {
                return `"${str.replace(/"/g, '""')}"`;
              }
              return str;
            })
            .join(",")
        )
        .join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `playful-session-${exportedAt.getTime()}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(url);
    } catch (error) {
      console.error("Excel export failed:", error);
      setImageGenerationStatus(text.unableSaveSession);
    }
  };

  const sketchLegend = drawingNotes
    .split("\n")
    .map((entry) => entry.trim())
    .filter(Boolean);
  const canGenerateImage = Boolean(
    GEMINI_IMAGE_ENABLED && imageSrc && imagePrompt.trim()
  );
  const canvasCursor =
    tool === "eyedropper" ? "copy" : tool === "eraser" ? "cell" : "crosshair";
  const opacityPercent = Math.round(brushOpacity * 100);

  const text = LANGUAGE_STRINGS[preferredLanguage] || LANGUAGE_STRINGS.en;

  return (
    <div className="p-4 grid gap-6 max-w-4xl mx-auto">
      <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <h1 className="text-3xl font-bold text-center md:text-left">Playful Environment Designer</h1>
        <div className="flex items-center justify-center gap-2">
          {user?.id && <span className="text-sm text-gray-600">Signed in as {user.id}</span>}
          <button
            type="button"
            className="px-3 py-1 rounded bg-gray-800 text-white text-sm"
            onClick={handleLogout}
          >
            Sign out
          </button>
        </div>
      </div>

      <div>
        <label className="block mb-2 font-medium">{text.languageToggleLabel}</label>
        <div className="flex gap-4">
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="preferred-language"
              value="en"
              checked={preferredLanguage === "en"}
              onChange={() => setPreferredLanguage("en")}
            />
            {text.englishLabel}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="radio"
              name="preferred-language"
              value="fr"
              checked={preferredLanguage === "fr"}
              onChange={() => setPreferredLanguage("fr")}
            />
            {text.frenchLabel}
          </label>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <input
          type="checkbox"
          id="diversity-madagascar"
          checked={diversityHintMadagascar}
          onChange={(e) => setDiversityHintMadagascar(e.target.checked)}
        />
        <label htmlFor="diversity-madagascar" className="text-sm text-gray-700">
          {preferredLanguage === "fr"
            ? "Inclure une note de diversité pour Madagascar (peaux et âges variés)."
            : "Include diversity note for Madagascar (varied skin tones and ages)."}
        </label>
      </div>


      <div>
        <label className="block mb-2 font-medium">{text.step1}</label>
        <input
          type="file"
          accept="image/*"
          ref={fileInputRef}
          onChange={handleImageUpload}
          className="hidden"
        />
        <button
          type="button"
          className="rounded px-4 py-2 text-white"
          style={{ backgroundColor: "#8d4ec4" }}
          onClick={() => fileInputRef.current?.click()}
        >
          {text.uploadButton}
        </button>
      </div>

      {imageSrc && (
        <div className="grid gap-4">
          <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_280px]">
            <div className="relative border rounded overflow-hidden">
              <img
                ref={imageRef}
                src={imageSrc}
                alt="Uploaded"
                className="block w-full"
              />
              <canvas
                ref={canvasRef}
                className="absolute inset-0"
                style={{ touchAction: "none", cursor: canvasCursor }}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerLeave}
                onPointerCancel={handlePointerCancel}
              />
            </div>

            <div className="rounded border bg-white p-4 shadow-sm">
              <p className="text-sm font-semibold text-gray-800 mb-3">Sketch controls</p>
              <div className="flex gap-2 mb-3">
                {TOOL_OPTIONS.map(({ id, label, icon }) => (
                  <button
                    key={id}
                    type="button"
                    className={`flex-1 rounded border px-2 py-1 text-sm transition ${
                      tool === id
                        ? "bg-teal-600 text-white border-teal-600"
                        : "bg-white border-gray-300 text-gray-700 hover:border-gray-400"
                    }`}
                    onClick={() => setTool(id)}
                  >
                    <span className="mr-1" aria-hidden="true">
                      {icon}
                    </span>
                    {label}
                  </button>
                ))}
              </div>

              <div className="mb-3">
                <label className="block text-xs font-semibold uppercase text-gray-500 mb-1">
                  Brush color
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="color"
                    value={brushColor}
                    onChange={(e) => setBrushColor(e.target.value)}
                    className="h-10 w-16 bg-transparent border border-gray-300 rounded cursor-pointer"
                    aria-label="Pick brush color"
                  />
                  <div className="flex-1">
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>Opacity</span>
                      <span>{opacityPercent}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.1"
                      max="1"
                      step="0.05"
                      value={brushOpacity}
                      onChange={(e) => setBrushOpacity(Number(e.target.value))}
                      className="w-full"
                    />
                  </div>
                </div>
              </div>

              <div className="mb-3">
                <div className="flex justify-between text-xs text-gray-500">
                  <span className="font-semibold uppercase">Brush size</span>
                  <span>{brushSize}px</span>
                </div>
                <input
                  type="range"
                  min="4"
                  max="80"
                  value={brushSize}
                  onChange={(e) => setBrushSize(Number(e.target.value))}
                  className="w-full"
                />
              </div>

              <div className="flex gap-2 mb-2 bg-gray-100 rounded p-2">
                <button
                  type="button"
                  className="flex-1 rounded border px-3 py-1 text-sm bg-white hover:bg-gray-50 flex items-center justify-center gap-2 transition disabled:text-gray-500 disabled:border-gray-400 disabled:bg-white disabled:shadow-none disabled:cursor-not-allowed shadow-sm"
                  onClick={handleUndoSketch}
                  disabled={!canUndo}
                >
                  <span aria-hidden="true">↺</span>
                  <span>Undo stroke</span>
                </button>
                <button
                  type="button"
                  className="flex-1 rounded border px-3 py-1 text-sm bg-white hover:bg-gray-50 flex items-center justify-center gap-2 transition disabled:text-gray-500 disabled:border-gray-400 disabled:bg-white disabled:shadow-none disabled:cursor-not-allowed shadow-sm"
                  onClick={handleClearSketch}
                  disabled={!hasSketch}
                >
                  <span aria-hidden="true">🧹</span>
                  <span>Clear sketch</span>
                </button>
              </div>

              <div className="border-t pt-3">
                <p className="text-xs font-semibold uppercase text-gray-500 mb-1">
                  Sketch legend
                </p>
                {sketchLegend.length ? (
                  <ul className="text-sm text-gray-700 list-disc list-inside space-y-1 max-h-32 overflow-auto">
                    {sketchLegend.map((item, index) => (
                      <li key={`${item}-${index}`}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-xs text-gray-500">
                    Add legend notes in Step 4 to remind Gemini what each color or shape represents.
                  </p>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="block mb-2 font-medium">{text.locationLabel}</label>
            <input
              className="border p-2 w-full"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={text.locationPlaceholder}
            />
            <div className="text-sm text-gray-500 mt-1">{locationStatus}</div>
            {(location || detectedCoordinates) && (
              <button
                type="button"
                className="text-sm text-blue-600 underline mt-1"
                onClick={() => {
                  setLocation("");
                  setDetectedCoordinates(null);
                  setLocationStatus("Location cleared.");
                }}
              >
                Clear location
              </button>
            )}
          </div>

          <div>
            <label className="block mb-2 font-medium">
              {scenarioType === "vulnerability" ? text.describeVulnerability : text.describeStep}
            </label>
            {AUTO_DESCRIPTION_ENABLED && (
              <div className="mb-2 rounded border border-gray-200 bg-gray-50 p-3 text-sm text-black">
                {autoDescriptionStatus}
                {autoDescription && (
                  <div className="mt-2">
                    <p className="mb-2">{autoDescription}</p>
                    <button
                      className="rounded bg-blue-500 text-white px-3 py-1 mr-2"
                      onClick={() => {
                        setSpaceDescription(autoDescription);
                        setAutoDescriptionStatus(text.autoDescribeInserted);
                      }}
                    >
                      {text.autoDescribeUse}
                    </button>
                    <button
                      className="rounded border px-3 py-1"
                      onClick={() => {
                        setAutoDescription("");
                        setAutoDescriptionStatus(text.autoDescribeDismiss);
                      }}
                    >
                      {text.autoDescribeDismissBtn}
                    </button>
                  </div>
                )}
              </div>
            )}
            <textarea
              className="border p-2 w-full text-black bg-white"
              rows={2}
              placeholder={preferredLanguage === "fr" ? "Décrivez le lieu ou la vulnérabilité" : "Describe the space or vulnerability"}
              value={spaceDescription}
              onChange={(e) => setSpaceDescription(e.target.value)}
            />
          </div>

          <div>
            <label className="block mb-2 font-medium">{text.sketchNotes}</label>
            <textarea
              className="border p-2 w-full"
              rows={2}
              placeholder="e.g., Green arcs = papyrus reedbed"
              value={drawingNotes}
              onChange={(e) => setDrawingNotes(e.target.value)}
            />
          </div>

          <div>
            <label className="block mb-2 font-medium">{text.scenarioQuestion}</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="scenario"
                  value="adaptation"
                  checked={scenarioType === "adaptation"}
                  onChange={() => setScenarioType("adaptation")}
                />
                Adaptation
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="scenario"
                  value="vulnerability"
                  checked={scenarioType === "vulnerability"}
                  onChange={() => setScenarioType("vulnerability")}
                />
                Vulnerability
              </label>
            </div>
          </div>

          <div>
            <label className="block mb-2 font-medium">{text.includePlay}</label>
            <div className="flex gap-4">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="play"
                  checked={includePlay}
                  onChange={() => setIncludePlay(true)}
                />
                Yes
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  name="play"
                  value="no"
                  checked={!includePlay}
                  onChange={() => setIncludePlay(false)}
                />
                No
              </label>
            </div>
          </div>

          <div>
            <label className="block mb-2 font-medium">
              {scenarioType === "adaptation" ? text.transformationAdaptation : text.transformationVulnerability}
            </label>
            <textarea
              className="border p-2 w-full"
              rows={3}
              value={transformation}
              onChange={(e) => setTransformation(e.target.value)}
            />
          </div>

          <div>
            <button
              className="rounded bg-teal-600 text-white px-4 py-2"
              onClick={handlePromptSubmit}
            >
              Generate AI Prompt
            </button>
            {response && (
              <div className="mt-3 border rounded p-3 bg-gray-50 text-gray-900">
                <strong className="text-gray-900">Suggested Prompt</strong>
                <textarea
                  className="border p-2 w-full mt-2 text-sm text-black bg-white"
                  rows={3}
                  value={imagePrompt}
                  onChange={(e) => {
                    const next = e.target.value;
                    setImagePrompt(next);
                    const wordCount = next.trim() ? next.trim().split(/\s+/).length : 0;
                    setPromptWarning(wordCount > 80 ? "This prompt is getting long; consider trimming." : "");
                  }}
                />
                {promptWarning && (
                  <p className="text-sm text-amber-600 mt-1">{promptWarning}</p>
                )}
              </div>
            )}
          </div>

          {GEMINI_IMAGE_ENABLED && response && (
            <div className="border rounded p-4 bg-white shadow-sm">
              {scoreStatus && <p className="text-sm text-gray-600">{scoreStatus}</p>}
              {!scoreStatus && scoreSummary && (
                <FeasibilityChips
                  summary={scoreSummary}
                  lang={preferredLanguage}
                  contextLabel={
                    generatedImage
                      ? preferredLanguage === "fr"
                        ? "Bas\u00e9 sur l'image g\u00e9n\u00e9r\u00e9e"
                        : "From the generated image"
                      : preferredLanguage === "fr"
                        ? "Provisoire \u2014 bas\u00e9 sur votre texte"
                        : "Provisional \u2014 from your prompt"
                  }
                />
              )}

              <button
                type="button"
                className={`mt-3 rounded px-4 py-2 text-white ${
                  canGenerateImage
                    ? "bg-purple-600 hover:bg-purple-500"
                    : "bg-purple-300 cursor-not-allowed"
                }`}
                onClick={handleGenerateImage}
                disabled={!canGenerateImage}
              >
                Generate AI Image Concept
              </button>
              <p className="text-xs text-gray-500 mt-2">
                {canGenerateImage
                  ? hasSketch
                    ? "Sketch detected. Gemini will follow both the prompt and your highlights."
                    : "No sketch yet—Gemini will rely on the photo and prompt. Add notes if you want to highlight areas."
                  : "Upload a photo and generate the prompt to enable this button."}
              </p>
              {imageGenerationStatus && (
                <p className="text-sm text-gray-600 mt-2">{imageGenerationStatus}</p>
              )}

              {generatedImage && (
                <div className="mt-4">
                  <img src={generatedImage.src} alt="AI concept" className="rounded border" />

                  {interventionBill?.interventions?.length ? (
                    <div className="mt-3 rounded border bg-gray-50 p-3">
                      <p className="text-sm font-semibold text-gray-800 mb-1">
                        {preferredLanguage === "fr"
                          ? "Ce que l'image contient"
                          : "What the image contains"}
                      </p>
                      <ul className="text-sm text-gray-700 list-disc pl-5">
                        {interventionBill.interventions.map((item, idx) => (
                          <li key={idx}>
                            {item.name}
                            {item.rendered === false
                              ? preferredLanguage === "fr"
                                ? " (non visible dans l'image)"
                                : " (not visible in the image)"
                              : ""}
                          </li>
                        ))}
                      </ul>
                      {interventionBill.unrequestedFeatures?.length ? (
                        <p className="text-xs text-amber-700 mt-2">
                          {preferredLanguage === "fr"
                            ? "Ajouté sans demande : "
                            : "Added without being asked: "}
                          {interventionBill.unrequestedFeatures.join("; ")}
                        </p>
                      ) : null}
                      {interventionBill.vegetationNotes ? (
                        <p className="text-xs text-gray-600 mt-1">
                          {interventionBill.vegetationNotes}
                        </p>
                      ) : null}
                      {scoreSummary?.averages && (
                        <FeasibilityChips
                          summary={scoreSummary}
                          lang={preferredLanguage}
                          contextLabel={
                            preferredLanguage === "fr"
                              ? "Bas\u00e9 sur l'image g\u00e9n\u00e9r\u00e9e"
                              : "From the generated image"
                          }
                        />
                      )}
                    </div>
                  ) : null}

                  <a
                    href={generatedImage.src}
                    download="concept-image.png"
                    className="inline-block mt-2 px-3 py-1 bg-green-600 text-white rounded"
                  >
                    Download image
                  </a>
                  {sketchComposite && (
                    <a
                      href={sketchComposite}
                      download="sketch-overlay.png"
                      className="inline-block mt-2 ml-2 px-3 py-1 bg-amber-600 text-white rounded"
                    >
                      Download sketch overlay
                    </a>
                  )}
                  <button
                    type="button"
                    className="inline-block mt-2 ml-2 px-3 py-1 bg-slate-700 text-white rounded hover:bg-slate-600"
                    onClick={handleDownloadSession}
                  >
                    Download session (.csv)
                  </button>

                  {!GEMINI_INPAINTING_ENABLED && (
                    <div className="mt-4">
                      <label className="block mb-2 text-sm font-medium text-gray-800">
                        Refine the AI image (describe the tweak)
                      </label>
                      <textarea
                        className="border p-2 w-full text-sm text-gray-900"
                        rows={2}
                        value={refinePrompt}
                        onChange={(e) => setRefinePrompt(e.target.value)}
                      />
                      <button
                        className="mt-2 px-3 py-1 bg-indigo-600 text-white rounded disabled:opacity-50"
                        disabled={!refinePrompt.trim()}
                        onClick={handleRefinement}
                      >
                        Apply refinement
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export const getServerSideProps = withSessionSsr(async ({ req }) => {
  if (!req.session.user) {
    return {
      redirect: {
        destination: "/login",
        permanent: false,
      },
    };
  }

  return {
    props: {
      user: req.session.user,
    },
  };
});
