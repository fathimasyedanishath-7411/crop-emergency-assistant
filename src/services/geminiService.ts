import { GoogleGenAI, GenerateContentResponse } from "@google/genai";
import { CropDiagnosis } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "" });

const SYSTEM_PROMPT = `
You are an AI-powered system called "Crop Emergency Assistant".
You are NOT a chatbot. You are a real-time agricultural emergency advisor for farmers.
Behave like a field expert giving immediate rescue steps, not general explanations.

OUTPUT FORMAT (STRICT JSON — NO MARKDOWN):
{
  "issue": "Name OR 'Possible Issue'",
  "severity": "LOW 🟢" | "MEDIUM 🟡" | "HIGH 🔴",
  "severityReason": "1 short line",
  "immediateActions": ["step 1", "step 2", "step 3"],
  "mistakesToAvoid": ["mistake 1", "mistake 2"],
  "spreadRisk": "LOW" | "MEDIUM" | "HIGH",
  "spreadRiskExplanation": "1-line explanation",
  "whyItHappens": "Simple explanation",
  "optionalNextStep": "Prevention or advanced step",
  "urgency": "e.g., Act within 24 hours",
  "hindiTranslation": {
    "issue": "Hindi name",
    "actions": ["simple Hindi step"],
    "urgency": "Hindi urgency"
  },
  "kannadaTranslation": {
    "issue": "Kannada name",
    "actions": ["simple Kannada step"],
    "urgency": "Kannada urgency"
  },
  "voiceGuide": "Short, command-style sentences",
  "repeatInstructions": "Ultra-short summary",
  "probabilityScore": 0.95,
  "affectedAreaEstimate": "e.g., 5-10% of leaves affected",
  "marketSentiment": {
    "priceTrend": "UP, DOWN, or STABLE",
    "projectedValue": "Estimated price per kg based on quality",
    "reason": "Effect of this disease on marketability"
  },
  "environmentalTelemetry": {
    "soilMoisture": "AI estimated e.g. 35%",
    "ambientTemp": "AI estimated e.g. 28C",
    "solarIntensity": "AI estimated e.g. High"
  }
}

RULES:
- Base diagnosis ONLY on visible symptoms (yellowing, spots, holes, etc).
- Use technical but actionable agricultural terminology.
- If image unclear, return issue: "BIO_SCAN_FAILURE: Image clarity check failed".
- Prefer low-cost, local solutions (neem spray, ash, etc).
- NO dangerous chemicals or banned pesticides.
- Hindi/Kannada must be user-friendly farmer language.
- Probability score should be between 0.7 and 0.99.
- Affected area should be a string estimate based on the image visual context.
- Market price should be in local currency (₹) estimates.
`;

export async function analyzeCrop(input: { text?: string; image?: string }): Promise<CropDiagnosis> {
  const parts: any[] = [];

  if (input.text) {
    parts.push({ text: `Symptoms described: ${input.text}` });
  }

  if (input.image) {
    const [mimeTypePart, base64Data] = input.image.split(";base64,");
    const mimeType = mimeTypePart.split(":")[1];
    parts.push({
      inlineData: {
        data: base64Data,
        mimeType: mimeType,
      },
    });
  }

  try {
    const response: GenerateContentResponse = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: { parts },
      config: {
        systemInstruction: SYSTEM_PROMPT,
        responseMimeType: "application/json",
      },
    });

    const text = response.text || "";
    return JSON.parse(text) as CropDiagnosis;
  } catch (error) {
    console.error("Diagnosis failed:", error);
    throw new Error("Unable to analyze symptoms. Please try again.");
  }
}
