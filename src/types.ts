export enum Severity {
  LOW = "LOW 🟢",
  MEDIUM = "MEDIUM 🟡",
  HIGH = "HIGH 🔴"
}

export interface WeatherData {
  temp: number;
  condition: string;
  humidity: string;
  wind: string;
  rainfall: string;
  alert?: {
    type: string;
    message: string;
    date: string;
  };
}

export interface Expert {
  id: string;
  name: string;
  specialty: string;
  rating: number;
  reviews: number;
  distance: string;
  avatar: string;
}

export interface CropTip {
  id: string;
  title: string;
  description: string;
  category: string;
  readTime: string;
}

export interface CropDiagnosis {
  id: string;
  timestamp: number;
  issue: string;
  severity: Severity;
  severityReason: string;
  immediateActions: string[];
  mistakesToAvoid: string[];
  spreadRisk: string;
  spreadRiskExplanation: string;
  whyItHappens: string;
  optionalNextStep: string;
  urgency: string;
  hindiTranslation: {
    issue: string;
    actions: string[];
    urgency: string;
  };
  kannadaTranslation: {
    issue: string;
    actions: string[];
    urgency: string;
  };
  voiceGuide: string;
  repeatInstructions: string;
  probabilityScore: number;
  affectedAreaEstimate: string;
  marketSentiment: {
    priceTrend: 'UP' | 'DOWN' | 'STABLE';
    projectedValue: string;
    reason: string;
  };
  environmentalTelemetry: {
    soilMoisture: string;
    ambientTemp: string;
    solarIntensity: string;
  };
  imageUrl?: string;
}
