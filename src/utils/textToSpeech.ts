// Utility for clean Text-to-Speech handling with Web Speech API
// Fixes Chrome/Safari Garbage Collection bug, long text truncation, and Markdown noise.

let activeUtterances: SpeechSynthesisUtterance[] = [];
let speechQueue: string[] = [];
let currentQueueIndex = 0;
let isSpeakingState = false;
let isPausedState = false;
let onStateChangeCallback: ((speaking: boolean, paused: boolean) => void) | null = null;

export function cleanTextForSpeech(text: string): string {
  if (!text) return "";
  
  // 1. Filter out injection tags and system-only blocks
  let cleaned = text
    .replace(/REASONING_CONTEXT_INJECTION_START[\s\S]*?REASONING_CONTEXT_INJECTION_END/g, "")
    .replace(/SISTEMA:/g, "")
    .replace(/ARQUITECTO:/g, "")
    .replace(/\[INFRASTRUCTURE_CONTEXT\][\s\S]*?\[INSTRUCTION\]/g, "") // remove the prompt if it leaked into response
    .replace(/\[\w+\]/g, "") // remove other brackets labels like [Google Gemini Inferencia]
    .replace(/---\s*### 🧬 Análisis Cognitivo Autónomo[\s\S]*/, "") // remove the autonomous cognitive analysis section
    .replace(/\*\*Respuesta Directa:\*\*\s*/g, ""); // remove explicit answer prefix

  return cleaned
    // Remove markdown headers, bold, italics, code blocks
    .replace(/```[\s\S]*?```/g, " Bloque de código omitido. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/#{1,6}\s?/g, "")
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, "$1")
    .replace(/_([^_]+)_/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[-*+]\s+/g, ". ")
    .replace(/\n+/g, ". ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitTextIntoSentences(text: string): string[] {
  const clean = cleanTextForSpeech(text);
  if (!clean) return [];

  // Split by sentence delimiters while retaining reasonable length chunks
  const rawSentences = clean.match(/[^.!?]+[.!?]+/g) || [clean];
  const chunks: string[] = [];

  for (const sentence of rawSentences) {
    const trimmed = sentence.trim();
    if (!trimmed) continue;
    if (trimmed.length <= 180) {
      chunks.push(trimmed);
    } else {
      // Split large sentences by commas or spaces
      const subParts = trimmed.split(/([,;:]\s+)/);
      let currentChunk = "";
      for (const part of subParts) {
        if ((currentChunk + part).length <= 180) {
          currentChunk += part;
        } else {
          if (currentChunk.trim()) chunks.push(currentChunk.trim());
          currentChunk = part;
        }
      }
      if (currentChunk.trim()) chunks.push(currentChunk.trim());
    }
  }

  return chunks.length > 0 ? chunks : [clean.slice(0, 300)];
}

export function stopSpeech() {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.cancel();
  activeUtterances = [];
  speechQueue = [];
  currentQueueIndex = 0;
  isSpeakingState = false;
  isPausedState = false;
  if (onStateChangeCallback) onStateChangeCallback(false, false);
}

export function pauseSpeech() {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.pause();
  isPausedState = true;
  if (onStateChangeCallback) onStateChangeCallback(true, true);
}

export function resumeSpeech() {
  if (!("speechSynthesis" in window)) return;
  window.speechSynthesis.resume();
  isPausedState = false;
  if (onStateChangeCallback) onStateChangeCallback(true, false);
}

export function speakText(
  text: string, 
  onStateChange?: (speaking: boolean, paused: boolean) => void
) {
  if (!("speechSynthesis" in window)) {
    console.warn("SpeechSynthesis not supported in this browser.");
    return;
  }

  stopSpeech();

  if (onStateChange) {
    onStateChangeCallback = onStateChange;
  }

  const chunks = splitTextIntoSentences(text);
  if (chunks.length === 0) return;

  speechQueue = chunks;
  currentQueueIndex = 0;
  isSpeakingState = true;
  isPausedState = false;

  if (onStateChangeCallback) onStateChangeCallback(true, false);

  // Chrome bug fix: allow speechSynthesis.cancel() to finalize before speak()
  setTimeout(() => {
    speakNextChunk();
  }, 50);
}

function speakNextChunk() {
  if (currentQueueIndex >= speechQueue.length) {
    stopSpeech();
    return;
  }

  const chunkText = speechQueue[currentQueueIndex];
  const utterance = new SpeechSynthesisUtterance(chunkText);
  utterance.lang = "es-ES";
  utterance.rate = 1.0;
  utterance.pitch = 1.0;

  // CRITICAL GC FIX: Keep reference in module-scoped activeUtterances array
  // so Chrome garbage collection does NOT destroy the utterance mid-speech!
  activeUtterances.push(utterance);

  utterance.onend = () => {
    // Remove from active references once finished
    activeUtterances = activeUtterances.filter(u => u !== utterance);
    currentQueueIndex++;
    speakNextChunk();
  };

  utterance.onerror = (e) => {
    console.warn("Speech utterance error:", e);
    activeUtterances = activeUtterances.filter(u => u !== utterance);
    currentQueueIndex++;
    if (currentQueueIndex < speechQueue.length) {
      speakNextChunk();
    } else {
      stopSpeech();
    }
  };

  window.speechSynthesis.speak(utterance);
}
