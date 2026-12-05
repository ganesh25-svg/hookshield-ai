import { NextResponse } from "next/server";
import cnnWeights from "@/lib/ml/cnnWeights";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    service: "HookShield AI",
    stage: "02 - The Hook (Deepfake Video, Voice & Panic Scam Shield)",
    cnnModel: cnnWeights.architecture,
    cnnValidationMetrics: cnnWeights.metrics,
    timestamp: new Date().toISOString(),
  });
}
