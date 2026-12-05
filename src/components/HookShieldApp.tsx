"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertOctagon,
  AudioWaveform,
  Camera,
  CheckCircle2,
  FileUp,
  Loader2,
  MessageSquareWarning,
  Mic,
  MicOff,
  Play,
  ShieldAlert,
  ShieldCheck,
  Square,
  Upload,
  Video,
  Volume2,
} from "lucide-react";
import { ElderSafetyBanner } from "./ElderSafetyBanner";
import { VideoFrameInspector } from "./VideoFrameInspector";
import { AudioForensicsPanel } from "./AudioForensicsPanel";
import { ComplaintAssistantPanel } from "./ComplaintAssistantPanel";
import { DEMO_SCENARIOS, type DemoScenario } from "@/lib/demo/scenarios";
import {
  analyzeVideoFramesWithCnn,
  type VideoCnnResult,
} from "@/lib/ml/videoCnn";
import {
  analyzeAudioSamples,
  type AudioForensicsResult,
} from "@/lib/ml/audioForensics";
import {
  analyzeScamHookText,
  type HookAnalysisResult,
} from "@/lib/ml/hookAnalyzer";
import {
  analyzeAudioFromUrl,
  extractFramesFromImageUrl,
  extractFramesFromVideoUrl,
  renderAnnotatedTraceFrame,
} from "@/lib/media/browserExtractors";

type InputMode = "video" | "audio" | "message";

export function HookShieldApp() {
  const [largeText, setLargeText] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeTab, setActiveTab] = useState<InputMode>("video");
  const [activeScenario, setActiveScenario] = useState<DemoScenario | null>(null);

  // User editable inputs
  const [messageText, setMessageText] = useState("");
  const [callerHint, setCallerHint] = useState("");
  const [mediaPreviewUrl, setMediaPreviewUrl] = useState<string | null>(null);
  const [mediaKind, setMediaKind] = useState<"video" | "audio" | "image" | null>(null);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  // Live microphone & camera states
  const [isRecordingMic, setIsRecordingMic] = useState(false);
  const [micSeconds, setMicSeconds] = useState(0);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micRecorderRef = useRef<MediaRecorder | null>(null);
  const micChunksRef = useRef<Blob[]>([]);
  const micTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Analysis progress & results
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisStepLabel, setAnalysisStepLabel] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [videoResult, setVideoResult] = useState<VideoCnnResult | null>(null);
  const [audioResult, setAudioResult] = useState<AudioForensicsResult | null>(null);
  const [hookResult, setHookResult] = useState<HookAnalysisResult | null>(null);
  const [showComplaintAnyway, setShowComplaintAnyway] = useState(false);

  const objectUrlsRef = useRef<string[]>([]);
  const demoVideoRef = useRef<HTMLVideoElement | null>(null);
  const demoAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      objectUrlsRef.current.forEach((u) => URL.revokeObjectURL(u));
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const speakText = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = 0.92; // Slightly slower, calmer cadence for elderly listeners
    utter.pitch = 1.0;
    utter.lang = "en-IN";
    utter.onstart = () => setIsSpeaking(true);
    utter.onend = () => setIsSpeaking(false);
    utter.onerror = () => setIsSpeaking(false);
    window.speechSynthesis.speak(utter);
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const runFullInspection = useCallback(
    async (opts: {
      videoUrl?: string;
      audioUrl?: string;
      imageUrl?: string;
      text?: string;
      phoneHint?: string;
      scenario?: DemoScenario | null;
    }) => {
      setIsAnalyzing(true);
      setErrorMsg(null);
      setVideoResult(null);
      setAudioResult(null);
      setHookResult(null);
      setShowComplaintAnyway(false);

      try {
        // 1. Analyze Hook text/transcript immediately
        const hook = analyzeScamHookText(opts.text || "", opts.phoneHint || "");
        setHookResult(hook);

        // 2. Analyze Video frames with trained 5-ch CNN if video or screenshot provided
        if (opts.videoUrl) {
          setAnalysisStepLabel("Extracting video frames & scanning face trace marks with CNN...");
          const { frames, durationSec } = await extractFramesFromVideoUrl(opts.videoUrl, 10, (pct) => {
            setAnalysisStepLabel(`Scanning video frames with CNN (${pct}%)...`);
          });
          const cnnRes = analyzeVideoFramesWithCnn(frames, durationSec, renderAnnotatedTraceFrame);
          setVideoResult(cnnRes);
        } else if (opts.imageUrl) {
          setAnalysisStepLabel("Inspecting face photo / screenshot for AI editing clues...");
          const { frames, durationSec } = await extractFramesFromImageUrl(opts.imageUrl);
          const cnnRes = analyzeVideoFramesWithCnn(frames, durationSec, renderAnnotatedTraceFrame);
          setVideoResult(cnnRes);
        }

        // 3. Analyze Audio track (dedicated WAV or embedded video audio track)
        const targetAudioUrl = opts.audioUrl || opts.videoUrl;
        if (targetAudioUrl) {
          setAnalysisStepLabel(
            "Checking voice Pitch, Rhythm, Frequency Pattern & Pronunciation..."
          );
          try {
            const audRes = await analyzeAudioFromUrl(targetAudioUrl);
            setAudioResult(audRes);
          } catch {
            // Uploaded silent video without audio track is still valid for CNN inspection
          }
        }
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : "Could not complete scan. Try another file.");
      } finally {
        setIsAnalyzing(false);
        setAnalysisStepLabel("");
      }
    },
    []
  );

  // Auto-load Demo 1 on initial mount? Let's keep initial screen super clean OR provide 1-click demos prominently,
  // and even better: run Demo 1 immediately when clicked!
  const handleRunDemo = async (scenario: DemoScenario) => {
    setActiveScenario(scenario);
    setActiveTab(scenario.mediaType);
    setMessageText(scenario.transcriptOrMessage);
    setCallerHint(scenario.callerPhone);
    setUploadedFileName(null);

    if (scenario.mediaType === "video" && scenario.videoPath) {
      setMediaKind("video");
      setMediaPreviewUrl(scenario.videoPath);
      await runFullInspection({
        videoUrl: scenario.videoPath,
        audioUrl: scenario.audioPath,
        text: scenario.transcriptOrMessage,
        phoneHint: scenario.callerPhone,
        scenario,
      });
    } else if (scenario.mediaType === "audio" && scenario.audioPath) {
      setMediaKind("audio");
      setMediaPreviewUrl(scenario.audioPath);
      await runFullInspection({
        audioUrl: scenario.audioPath,
        text: scenario.transcriptOrMessage,
        phoneHint: scenario.callerPhone,
        scenario,
      });
    } else {
      setMediaKind(null);
      setMediaPreviewUrl(null);
      await runFullInspection({
        text: scenario.transcriptOrMessage,
        phoneHint: scenario.callerPhone,
        scenario,
      });
    }
  };

  const handleFileUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "video" | "audio" | "image"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.push(url);
    setActiveScenario(null);
    setUploadedFileName(file.name);
    setMediaKind(kind);
    setMediaPreviewUrl(url);

    if (kind === "video") {
      await runFullInspection({
        videoUrl: url,
        text: messageText,
        phoneHint: callerHint,
      });
    } else if (kind === "audio") {
      await runFullInspection({
        audioUrl: url,
        text: messageText,
        phoneHint: callerHint,
      });
    } else {
      await runFullInspection({
        imageUrl: url,
        text: messageText,
        phoneHint: callerHint,
      });
    }
  };

  const startMicRecording = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;
      const recorder = new MediaRecorder(stream);
      micChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) micChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        const blob = new Blob(micChunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const url = URL.createObjectURL(blob);
        objectUrlsRef.current.push(url);
        setMediaKind("audio");
        setMediaPreviewUrl(url);
        setUploadedFileName("Live Microphone Recording");
        await runFullInspection({
          audioUrl: url,
          text: messageText,
          phoneHint: callerHint,
        });
      };
      micRecorderRef.current = recorder;
      recorder.start();
      setIsRecordingMic(true);
      setMicSeconds(0);
      micTimerRef.current = setInterval(() => {
        setMicSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setErrorMsg(
        "Microphone permission was blocked. You can still upload an audio file or try any live demo above."
      );
    }
  };

  const stopMicRecording = () => {
    if (micTimerRef.current) clearInterval(micTimerRef.current);
    micRecorderRef.current?.stop();
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecordingMic(false);
  };

  // Also test quick webcam 3-second capture for live video call check
  const handleQuickCameraCheck = async () => {
    setErrorMsg(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      await video.play();
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 240;
      const ctx = canvas.getContext("2d");
      ctx?.drawImage(video, 0, 0, 320, 240);
      stream.getTracks().forEach((t) => t.stop());
      const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
      setMediaKind("image");
      setMediaPreviewUrl(dataUrl);
      setUploadedFileName("Live Camera Snapshot");
      await runFullInspection({
        imageUrl: dataUrl,
        text: messageText,
        phoneHint: callerHint,
      });
    } catch {
      setErrorMsg(
        "Camera permission unavailable on this device. Please upload a video/screenshot or click a demo."
      );
    }
  };

  // Fuse overall combined verdict across Video CNN + Audio DSP + Hook Analyzer
  const hasAnyResult = Boolean(videoResult || audioResult || (hookResult && messageText.trim()));

  let combinedScore = 0;
  if (hasAnyResult) {
    const scores: Array<{ score: number; weight: number }> = [];
    if (videoResult) scores.push({ score: videoResult.overallRiskScore, weight: 0.42 });
    if (audioResult) scores.push({ score: audioResult.overallRiskScore, weight: 0.35 });
    if (hookResult && messageText.trim()) scores.push({ score: hookResult.riskScore, weight: 0.35 });

    const totalW = scores.reduce((a, b) => a + b.weight, 0) || 1;
    const weightedAvg = scores.reduce((a, b) => a + b.score * b.weight, 0) / totalW;
    const maxSingle = Math.max(...scores.map((s) => s.score));
    combinedScore = Math.round(maxSingle * 0.55 + weightedAvg * 0.45);
  }

  const combinedVerdict: "SAFE" | "CAUTION" | "DANGER" =
    combinedScore >= 60 ? "DANGER" : combinedScore >= 36 ? "CAUTION" : "SAFE";

  const forensicHighlights: string[] = [];
  if (videoResult && videoResult.overallRiskScore >= 45) {
    forensicHighlights.push(videoResult.elderSummary);
  }
  if (audioResult && audioResult.overallRiskScore >= 45) {
    forensicHighlights.push(audioResult.elderSummary);
  }
  if (hookResult && hookResult.signals.length > 0) {
    forensicHighlights.push(
      `Scam pressure hooks detected: ${hookResult.signals.map((s) => s.title).join(", ")}`
    );
  }
  if (forensicHighlights.length === 0) {
    forensicHighlights.push("Verified audio, video, and message signals.");
  }

  const primaryPlainVerdictMessage =
    combinedVerdict === "DANGER"
      ? "STOP! This looks like an AI Scam. Do NOT send money, share OTPs, or stay on this call."
      : combinedVerdict === "CAUTION"
      ? "BE CAREFUL! Unusual signs found. Hang up and verify using a trusted saved phone number."
      : "LOOKS SAFE. No deepfake face edits, AI voice cloning, or scam panic hooks were detected.";

  return (
    <div className={`min-h-screen bg-slate-50 ${largeText ? "elder-large-mode" : ""}`}>
      <ElderSafetyBanner
        largeText={largeText}
        onToggleLargeText={() => setLargeText((s) => !s)}
        isSpeaking={isSpeaking}
        onStopSpeaking={stopSpeaking}
        hasDanger={hasAnyResult && combinedVerdict === "DANGER"}
        onSpeakEmergencyGuide={() =>
          speakText(
            "Welcome to HookShield AI. If someone on a phone or video call says you are under digital arrest, or begs for urgent secret money, take a deep breath. Hang up right away. Pick a demo or upload your call, video, or WhatsApp message to check it in seconds."
          )
        }
      />

      <main className="mx-auto max-w-6xl space-y-6 px-4 py-6 sm:py-8">
        {/* Hero Card */}
        <section className="rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-900 via-slate-900 to-blue-950 p-6 sm:p-8 text-white shadow-lg">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300 border border-amber-400/30">
              STOPPING THE HOOK BEFORE MONEY MOVES
            </div>
            <h1 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight leading-tight">
              Got a Scary Video Call, Strange Voice, or Urgent WhatsApp Threat?
            </h1>
            <p className="mt-3 text-base sm:text-lg text-slate-200 leading-relaxed">
              Check if a face or voice is AI-faked in seconds using simple plain English. If it is
              a scam, our One-Click Assistant prepares your proof and helps file an official
              cybercrime report right away.
            </p>
          </div>

          {/* 1-Click Built-in Demo Scenarios */}
          <div className="mt-6">
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-amber-300">
                1-Click Live Scam Demos (Try Right Now — Real Deepfake Video &amp; Audio Data)
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {DEMO_SCENARIOS.map((sc) => {
                const selected = activeScenario?.id === sc.id;
                const isSafeDemo = sc.expectedVerdict === "SAFE";
                return (
                  <button
                    key={sc.id}
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() => handleRunDemo(sc)}
                    className={`group flex flex-col justify-between rounded-xl border p-3.5 text-left transition ${
                      selected
                        ? "border-amber-400 bg-white/15 ring-2 ring-amber-400"
                        : "border-white/15 bg-white/5 hover:bg-white/10 hover:border-white/30"
                    }`}
                  >
                    <div>
                      <span
                        className={`inline-block rounded px-2 py-0.5 text-[10px] font-bold ${
                          isSafeDemo
                            ? "bg-emerald-500/25 text-emerald-200"
                            : "bg-red-500/30 text-red-200"
                        }`}
                      >
                        {sc.badge}
                      </span>
                      <div className="mt-2 text-sm font-bold text-white leading-snug">
                        {sc.title}
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-snug">
                        {sc.elderSubtitle}
                      </p>
                    </div>
                    <div className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-amber-300 group-hover:underline">
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Run AI Check
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Step 1: Flexible Any-Device Input Panel */}
        <section className="rounded-2xl border-2 border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="text-xl font-extrabold text-slate-900">
                Step 1: Choose What You Want to Check
              </h2>
              <p className="text-sm text-slate-600">
                Works on any phone, tablet, or computer. Upload a file, use your mic/camera, or
                paste a scary message.
              </p>
            </div>
          </div>

          {/* Huge Elder-Friendly Input Tabs */}
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => setActiveTab("video")}
              className={`flex items-center gap-3 rounded-xl border-2 p-4 text-left transition ${
                activeTab === "video"
                  ? "border-blue-700 bg-blue-50 text-blue-950"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <Video className="h-7 w-7 shrink-0 text-blue-700" />
              <div>
                <div className="text-base font-extrabold">Check Video Call / Photo</div>
                <div className="text-xs text-slate-600">Finds AI face-swap clues frame by frame</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("audio")}
              className={`flex items-center gap-3 rounded-xl border-2 p-4 text-left transition ${
                activeTab === "audio"
                  ? "border-blue-700 bg-blue-50 text-blue-950"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <AudioWaveform className="h-7 w-7 shrink-0 text-blue-700" />
              <div>
                <div className="text-base font-extrabold">Check Voice / Phone Call</div>
                <div className="text-xs text-slate-600">Checks pitch, rhythm, frequency &amp; speech</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("message")}
              className={`flex items-center gap-3 rounded-xl border-2 p-4 text-left transition ${
                activeTab === "message"
                  ? "border-blue-700 bg-blue-50 text-blue-950"
                  : "border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100"
              }`}
            >
              <MessageSquareWarning className="h-7 w-7 shrink-0 text-blue-700" />
              <div>
                <div className="text-base font-extrabold">Check WhatsApp / SMS</div>
                <div className="text-xs text-slate-600">Spots panic deadlines, fake links &amp; threats</div>
              </div>
            </button>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-12">
            {/* Left Input Controls */}
            <div className="min-w-0 space-y-4 lg:col-span-6">
              {activeTab === "video" && (
                <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-5 space-y-3">
                  <div className="text-base font-bold text-slate-900">
                    Upload a Recorded Video Call or Screenshot
                  </div>
                  <p className="text-xs text-slate-600">
                    Supports MP4, WebM, MOV video clips or JPG/PNG video-call screenshots.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800">
                      <Upload className="h-4 w-4" />
                      Upload Video File
                      <input
                        type="file"
                        accept="video/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, "video")}
                      />
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-blue-300 bg-white px-4 py-2.5 text-sm font-bold text-blue-900 hover:bg-blue-50">
                      <FileUp className="h-4 w-4" />
                      Upload Screenshot Photo
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, "image")}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleQuickCameraCheck}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
                    >
                      <Camera className="h-4 w-4" />
                      Snap Other Screen
                    </button>
                  </div>
                </div>
              )}

              {activeTab === "audio" && (
                <div className="rounded-xl border-2 border-dashed border-blue-300 bg-blue-50/40 p-5 space-y-3">
                  <div className="text-base font-bold text-slate-900">
                    Upload Voice Note / Call Recording OR Listen Live
                  </div>
                  <p className="text-xs text-slate-600">
                    Put your phone call on speaker and tap &ldquo;Record Call Voice&rdquo;, or
                    upload any WAV / MP3 / M4A / WebM voice message.
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-800">
                      <Upload className="h-4 w-4" />
                      Upload Voice / Audio
                      <input
                        type="file"
                        accept="audio/*"
                        className="hidden"
                        onChange={(e) => handleFileUpload(e, "audio")}
                      />
                    </label>

                    {!isRecordingMic ? (
                      <button
                        type="button"
                        onClick={startMicRecording}
                        className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-red-700"
                      >
                        <Mic className="h-4 w-4" />
                        Record Speakerphone Live
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={stopMicRecording}
                        className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-amber-300 animate-pulse"
                      >
                        <Square className="h-4 w-4 fill-current" />
                        Stop &amp; Analyze ({micSeconds}s)
                      </button>
                    )}
                  </div>
                  {isRecordingMic && (
                    <div className="flex items-center gap-2 text-xs font-semibold text-red-700">
                      <MicOff className="h-4 w-4" />
                      Listening clearly... Hold near the speaker for 5–10 seconds, then press Stop.
                    </div>
                  )}
                </div>
              )}

              {/* Media Preview Player */}
              {mediaPreviewUrl && (
                <div className="rounded-xl border border-slate-200 bg-slate-950 p-3 text-white">
                  <div className="mb-2 flex items-center justify-between text-xs text-slate-300">
                    <span className="font-semibold">
                      {activeScenario
                        ? `Active Demo: ${activeScenario.title}`
                        : `Loaded File: ${uploadedFileName || "Media"}`}
                    </span>
                    <span className="rounded bg-white/10 px-2 py-0.5 uppercase">
                      {mediaKind}
                    </span>
                  </div>
                  {mediaKind === "video" && (
                    <div className="space-y-2">
                      <video
                        ref={demoVideoRef}
                        src={mediaPreviewUrl}
                        poster={activeScenario?.posterImagePath}
                        controls
                        playsInline
                        onPlay={() => {
                          if (demoAudioRef.current) {
                            demoAudioRef.current.currentTime =
                              demoVideoRef.current?.currentTime || 0;
                            demoAudioRef.current.play().catch(() => {});
                          }
                        }}
                        onPause={() => demoAudioRef.current?.pause()}
                        onEnded={() => demoAudioRef.current?.pause()}
                        className="mx-auto max-h-56 w-full rounded-lg bg-black object-contain"
                      />
                      {activeScenario?.audioPath && (
                        <audio
                          ref={demoAudioRef}
                          src={activeScenario.audioPath}
                          controls
                          className="h-9 w-full"
                        />
                      )}
                    </div>
                  )}
                  {mediaKind === "audio" && (
                    <audio src={mediaPreviewUrl} controls className="w-full" />
                  )}
                  {mediaKind === "image" && (
                    <img
                      src={mediaPreviewUrl}
                      alt="Uploaded inspection preview"
                      className="mx-auto max-h-56 rounded-lg object-contain"
                    />
                  )}
                </div>
              )}
            </div>

            {/* Right Text / Call Transcript / WhatsApp Hook Input */}
            <div className="min-w-0 space-y-3 lg:col-span-6">
              <div>
                <label className="block text-sm font-bold text-slate-900">
                  What did they say or write? (WhatsApp message, SMS, or what caller demanded)
                </label>
                <textarea
                  rows={4}
                  value={messageText}
                  onChange={(e) => setMessageText(e.target.value)}
                  placeholder="Example: 'This is CBI Officer. You are under digital arrest. Transfer Rs. 50,000 within 30 minutes and do not tell your family...'"
                  className="mt-1.5 w-full rounded-xl border border-slate-300 p-3 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-bold text-slate-700">
                    Caller Phone / Sender Number (Optional)
                  </label>
                  <input
                    type="text"
                    value={callerHint}
                    onChange={(e) => setCallerHint(e.target.value)}
                    placeholder="+91 98..."
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm text-slate-900"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() =>
                      runFullInspection({
                        videoUrl: mediaKind === "video" ? mediaPreviewUrl || undefined : undefined,
                        audioUrl:
                          mediaKind === "audio"
                            ? mediaPreviewUrl || undefined
                            : activeScenario?.audioPath,
                        imageUrl: mediaKind === "image" ? mediaPreviewUrl || undefined : undefined,
                        text: messageText,
                        phoneHint: callerHint,
                        scenario: activeScenario,
                      })
                    }
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-slate-800 disabled:opacity-60"
                  >
                    {isAnalyzing ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Checking...
                      </>
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4 text-amber-300" />
                        Check Everything Now
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {isAnalyzing && (
            <div className="mt-4 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm font-bold text-blue-900">
              <Loader2 className="h-5 w-5 animate-spin shrink-0" />
              <span>{analysisStepLabel || "Analyzing media & scam clues..."}</span>
            </div>
          )}

          {errorMsg && (
            <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm font-semibold text-red-800">
              {errorMsg}
            </div>
          )}
        </section>

        {/* Step 2: Plain-English Overall Verdict Banner */}
        {hasAnyResult && !isAnalyzing && (
          <section
            className={`rounded-2xl border-2 p-5 sm:p-6 shadow-md ${
              combinedVerdict === "DANGER"
                ? "border-red-500 bg-red-50"
                : combinedVerdict === "CAUTION"
                ? "border-amber-400 bg-amber-50"
                : "border-emerald-500 bg-emerald-50"
            }`}
          >
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-4">
                <div
                  className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl ${
                    combinedVerdict === "DANGER"
                      ? "bg-red-600 text-white"
                      : combinedVerdict === "CAUTION"
                      ? "bg-amber-500 text-slate-950"
                      : "bg-emerald-600 text-white"
                  }`}
                >
                  {combinedVerdict === "DANGER" ? (
                    <AlertOctagon className="h-8 w-8" />
                  ) : combinedVerdict === "CAUTION" ? (
                    <ShieldAlert className="h-8 w-8" />
                  ) : (
                    <CheckCircle2 className="h-8 w-8" />
                  )}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Step 2: Instant Safety Answer
                    </span>
                    <span
                      className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                        combinedVerdict === "DANGER"
                          ? "bg-red-600 text-white"
                          : combinedVerdict === "CAUTION"
                          ? "bg-amber-500 text-slate-950"
                          : "bg-emerald-600 text-white"
                      }`}
                    >
                      {combinedVerdict} • {combinedScore}% OVERALL SCAM RISK
                    </span>
                  </div>
                  <h2 className="mt-1.5 text-2xl font-extrabold text-slate-900">
                    {primaryPlainVerdictMessage}
                  </h2>
                  {hookResult && hookResult.scamCategory !== "Safe / Normal Conversation" && (
                    <p className="mt-1 text-sm font-semibold text-slate-800">
                      Detected Pattern: {hookResult.scamCategory} — {hookResult.realityCheckTip}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() =>
                    speakText(
                      `${primaryPlainVerdictMessage} ${forensicHighlights.join(". ")} ${
                        combinedVerdict !== "SAFE"
                          ? "Scroll down to use the One Click Complaint Assistant to save your proof and report this number."
                          : ""
                      }`
                    )
                  }
                  className="inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
                >
                  <Volume2 className="h-4 w-4 text-amber-300" />
                  Read Result Aloud
                </button>
                {combinedVerdict !== "SAFE" && (
                  <a
                    href="#complaint-assistant"
                    className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-extrabold text-white shadow-sm hover:bg-red-700"
                  >
                    Report This Scam (Step 3)
                  </a>
                )}
              </div>
            </div>
          </section>
        )}

        {/* Frame-by-Frame CNN Video Inspector */}
        {videoResult && <VideoFrameInspector result={videoResult} />}

        {/* Pitch / Rhythm / Frequency / Pronunciation Audio Inspector */}
        {audioResult && <AudioForensicsPanel result={audioResult} />}

        {/* Scam "The Hook" Language & Entity Breakdown */}
        {hookResult && messageText.trim() && (
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  Message &amp; Pressure Trick Check (&ldquo;The Hook&rdquo; Detector)
                </h3>
                <p className="text-sm text-slate-600">{hookResult.elderPlainWarning}</p>
              </div>
              <span
                className={`rounded-full px-3.5 py-1 text-sm font-bold ${
                  hookResult.verdict === "DANGER"
                    ? "bg-red-100 text-red-800 border border-red-300"
                    : hookResult.verdict === "CAUTION"
                    ? "bg-amber-100 text-amber-800 border border-amber-300"
                    : "bg-emerald-100 text-emerald-800 border border-emerald-300"
                }`}
              >
                {hookResult.verdict} • {hookResult.riskScore}% Hook Pressure
              </span>
            </div>

            {hookResult.signals.length > 0 ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {hookResult.signals.map((sig) => (
                  <div
                    key={sig.id}
                    className="rounded-xl border border-red-200 bg-red-50/60 p-3.5"
                  >
                    <div className="text-sm font-extrabold text-red-950">{sig.title}</div>
                    <p className="mt-1 text-xs text-slate-800">{sig.elderAdvice}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {sig.matchedPhrases.map((p) => (
                        <span
                          key={p}
                          className="rounded bg-white px-2 py-0.5 text-[11px] font-bold text-red-800 border border-red-200"
                        >
                          &ldquo;{p}&rdquo;
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm font-semibold text-emerald-900">
                No urgent threats, fake authority impersonation, or secret transfer demands were
                spotted in this text.
              </div>
            )}

            {(hookResult.extractedPhones.length > 0 ||
              hookResult.extractedUrls.length > 0 ||
              hookResult.extractedUpiIds.length > 0 ||
              hookResult.extractedAmounts.length > 0) && (
              <div className="mt-4 rounded-xl bg-slate-100 p-3.5 text-xs space-y-1">
                <div className="font-bold uppercase tracking-wider text-slate-600">
                  Automatically Pulled Out for Your Complaint Report
                </div>
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-slate-800">
                  {hookResult.extractedPhones.length > 0 && (
                    <span>
                      <strong>Phone(s):</strong> {hookResult.extractedPhones.join(", ")}
                    </span>
                  )}
                  {hookResult.extractedUrls.length > 0 && (
                    <span>
                      <strong>Suspicious URL(s):</strong> {hookResult.extractedUrls.join(", ")}
                    </span>
                  )}
                  {hookResult.extractedUpiIds.length > 0 && (
                    <span>
                      <strong>UPI ID(s):</strong> {hookResult.extractedUpiIds.join(", ")}
                    </span>
                  )}
                  {hookResult.extractedAmounts.length > 0 && (
                    <span>
                      <strong>Amount Mentioned:</strong> {hookResult.extractedAmounts.join(", ")}
                    </span>
                  )}
                </div>
              </div>
            )}
          </section>
        )}

        {/* Step 3: 2-Level Automated Complaint Assistant (Auto-shown on CAUTION/DANGER; optional on SAFE) */}
        {hasAnyResult && !isAnalyzing && combinedVerdict === "SAFE" && !showComplaintAnyway && (
          <section
            id="complaint-assistant"
            className="rounded-2xl border-2 border-emerald-200 bg-white p-5 sm:p-6 shadow-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-900">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  NO CYBERCRIME COMPLAINT NEEDED
                </div>
                <h2 className="mt-2 text-xl font-extrabold text-slate-900">
                  This Check Looks Safe — No Fraud Report Prepared
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  Because HookShield AI found no deepfake face clues, cloned voice anomalies, or
                  scam pressure hooks, we did not generate a cybercrime accusation. If you still
                  feel suspicious, you can open the 2-Level Complaint Assistant manually.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowComplaintAnyway(true)}
                className="shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-sm font-bold text-slate-800 hover:bg-slate-100"
              >
                Open Complaint Assistant Anyway
              </button>
            </div>
          </section>
        )}

        {hasAnyResult && !isAnalyzing && (combinedVerdict !== "SAFE" || showComplaintAnyway) && (
          <ComplaintAssistantPanel
            scamCategory={hookResult?.scamCategory ?? "Suspicious Communication"}
            overallRiskScore={combinedScore}
            verdict={combinedVerdict}
            initialPhone={
              callerHint ||
              hookResult?.extractedPhones[0] ||
              activeScenario?.callerPhone ||
              ""
            }
            initialChannel={activeScenario?.channel ?? "WhatsApp Video Call"}
            initialUrls={hookResult?.extractedUrls ?? []}
            initialUpiIds={hookResult?.extractedUpiIds ?? []}
            initialAmount={
              hookResult?.extractedAmounts[0] || activeScenario?.amountDemanded || ""
            }
            elderThreatSummary={
              videoResult?.elderSummary ||
              audioResult?.elderSummary ||
              hookResult?.elderPlainWarning ||
              "Suspicious impersonation detected."
            }
            forensicHighlights={forensicHighlights}
            originalTextOrTranscript={messageText}
            capturedScreenshotDataUrl={
              videoResult?.frames[videoResult.peakSuspiciousFrameIndex]?.annotatedPreviewUrl
            }
            onSpeakText={speakText}
          />
        )}

        {/* Evaluator & Architecture Transparency Footer */}
        <footer className="rounded-2xl border border-slate-200 bg-white p-5 text-xs text-slate-600">
          <div className="font-bold text-slate-800">
            HookShield AI — Built for PromptWars x Quad Bengaluru (Fraud Shield: Stage 02 — The Hook)
          </div>
          <p className="mt-1 leading-relaxed">
            Runs 100% locally in the browser on any smartphone or desktop so private family calls
            never leave the user&apos;s device: (1) Trained 5-channel Spatial-Temporal Conv2D CNN
            modeled on FaceForensics++ SRM noise residuals &amp; DFDC temporal flicker, (2) Real
            Web Audio Radix-2 FFT + Autocorrelation DSP inspecting Pitch, Rhythm, Frequency Pattern,
            and Pronunciation, (3) Psychological Hook &amp; Entity Extraction, and (4) 2-Level
            Automated Cybercrime Complaint Assistant for{" "}
            <span className="font-semibold text-slate-800">cybercrime.gov.in</span>,{" "}
            <span className="font-semibold text-slate-800">Sanchar Saathi Chakshu</span>, and{" "}
            <span className="font-semibold text-slate-800">1930 Helpline</span>.
          </p>
        </footer>
      </main>
    </div>
  );
}
