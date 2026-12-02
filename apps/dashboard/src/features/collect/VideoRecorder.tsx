import { Circle, RotateCcw, Square, Upload, Video } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { formatBytes, formatSeconds } from "@kindwall/shared";
import type { RecordedVideo } from "./submission";

type Phase =
  | { kind: "idle" }
  | { kind: "asking" }
  | { kind: "ready" }
  | { kind: "recording"; startedAt: number }
  | { kind: "done"; url: string }
  | { kind: "error"; message: string };

const RECORDING_TYPES = [
  "video/webm;codecs=vp9,opus",
  "video/webm;codecs=vp8,opus",
  "video/webm",
  "video/mp4",
];

/** The first format this browser can record: WebM in Chrome and Firefox, MP4 in Safari. */
export function pickRecordingType(): string | undefined {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return undefined;
  }
  return RECORDING_TYPES.find((type) => MediaRecorder.isTypeSupported(type));
}

function canRecord(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    pickRecordingType() !== undefined
  );
}

/**
 * Records a short video with the camera and microphone, with a countdown to the space's limit,
 * a preview and re-record. Anyone who can't or won't record can upload a file instead.
 */
export function VideoRecorder({
  label,
  hint,
  maxSeconds,
  maxBytes,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  maxSeconds: number;
  maxBytes: number;
  value: RecordedVideo | null;
  onChange: (video: RecordedVideo | null) => void;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [elapsed, setElapsed] = useState(0);
  const [recordable] = useState(canRecord);
  // Kept outside state, so changing phase (ready → recording) never closes the camera.
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const liveRef = useRef<HTMLVideoElement>(null);
  const urlRef = useRef<string | null>(null);

  const closeCamera = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  const setPreviewUrl = (url: string | null) => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = url;
  };

  // Turn the camera off and free the preview when the recorder goes away.
  useEffect(() => {
    const recorders = recorderRef;
    const streams = streamRef;
    const urls = urlRef;
    return () => {
      const recorder = recorders.current;
      if (recorder && recorder.state !== "inactive") {
        recorder.onstop = null;
        recorder.stop();
      }
      streams.current?.getTracks().forEach((track) => track.stop());
      if (urls.current) URL.revokeObjectURL(urls.current);
    };
  }, []);

  // Show the live camera while it's on.
  useEffect(() => {
    if ((phase.kind === "ready" || phase.kind === "recording") && liveRef.current) {
      liveRef.current.srcObject = streamRef.current;
    }
  }, [phase.kind]);

  // Countdown, stopping on its own at the limit.
  useEffect(() => {
    if (phase.kind !== "recording") return;
    const id = window.setInterval(() => {
      const seconds = (Date.now() - phase.startedAt) / 1000;
      setElapsed(seconds);
      if (seconds >= maxSeconds) recorderRef.current?.stop();
    }, 250);
    return () => window.clearInterval(id);
  }, [phase, maxSeconds]);

  const turnOnCamera = async () => {
    setPhase({ kind: "asking" });
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" },
        audio: true,
      });
      streamRef.current = stream;
      setPhase({ kind: "ready" });
    } catch {
      setPhase({
        kind: "error",
        message:
          "The camera didn't turn on. Allow camera and microphone access in your browser, or upload a video instead.",
      });
    }
  };

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    const mimeType = pickRecordingType();
    const recorder = new MediaRecorder(
      stream,
      mimeType ? { mimeType, videoBitsPerSecond: 1_500_000 } : undefined,
    );
    chunksRef.current = [];
    const startedAt = Date.now();
    recorder.ondataavailable = (e) => {
      if (e.data.size) chunksRef.current.push(e.data);
    };
    recorder.onstop = () => {
      const type = (recorder.mimeType || mimeType || "video/webm").split(";")[0] ?? "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      const seconds = Math.min(maxSeconds, (Date.now() - startedAt) / 1000);
      closeCamera();
      if (blob.size > maxBytes) {
        setPhase({
          kind: "error",
          message: `That recording is ${formatBytes(blob.size)}, over the ${formatBytes(maxBytes)} limit. Try a shorter one.`,
        });
        return;
      }
      const url = URL.createObjectURL(blob);
      setPreviewUrl(url);
      setPhase({ kind: "done", url });
      onChange({ blob, seconds, filename: `testimonial.${type.includes("mp4") ? "mp4" : "webm"}` });
    };
    recorderRef.current = recorder;
    recorder.start(1000);
    setElapsed(0);
    setPhase({ kind: "recording", startedAt });
  };

  const chooseFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > maxBytes) {
      setPhase({
        kind: "error",
        message: `That video is ${formatBytes(file.size)}, over the ${formatBytes(maxBytes)} limit.`,
      });
      return;
    }
    closeCamera();
    const url = URL.createObjectURL(file);
    const probe = document.createElement("video");
    probe.preload = "metadata";
    const accept = (seconds: number) => {
      setPreviewUrl(url);
      setPhase({ kind: "done", url });
      onChange({ blob: file, seconds, filename: file.name });
    };
    probe.onloadedmetadata = () => {
      const seconds = Number.isFinite(probe.duration) ? probe.duration : 0;
      if (seconds > maxSeconds + 1) {
        URL.revokeObjectURL(url);
        setPhase({
          kind: "error",
          message: `That video is ${formatSeconds(seconds)} long. The limit here is ${formatSeconds(maxSeconds)}.`,
        });
        return;
      }
      accept(seconds);
    };
    probe.onerror = () => accept(0);
    probe.src = url;
  };

  const startOver = () => {
    closeCamera();
    setPreviewUrl(null);
    onChange(null);
    setPhase({ kind: "idle" });
  };

  const remaining = Math.max(0, Math.ceil(maxSeconds - elapsed));
  const doneUrl = phase.kind === "done" ? phase.url : null;

  return (
    <div className="recorder" data-phase={phase.kind}>
      <span className="collect-label">{label}</span>
      {doneUrl || value ? (
        <div className="recorder__done">
          {doneUrl ? (
            <video className="recorder__screen" src={doneUrl} controls playsInline />
          ) : null}
          <button type="button" className="text-btn" onClick={startOver}>
            <RotateCcw aria-hidden="true" /> Record or choose another
          </button>
        </div>
      ) : phase.kind === "ready" || phase.kind === "recording" ? (
        <div className="recorder__live">
          <video
            ref={liveRef}
            className="recorder__screen recorder__screen--mirror"
            autoPlay
            muted
            playsInline
          />
          <div className="recorder__bar">
            {phase.kind === "recording" ? (
              <>
                <span className="recorder__rec" aria-live="polite">
                  <Circle aria-hidden="true" /> {formatSeconds(remaining)} left
                </span>
                <button
                  type="button"
                  className="brand-btn brand-btn--small"
                  onClick={() => recorderRef.current?.stop()}
                >
                  <Square aria-hidden="true" /> Stop
                </button>
              </>
            ) : (
              <>
                <span className="recorder__tip">
                  Look at the camera and talk like you would to a friend.
                </span>
                <button
                  type="button"
                  className="brand-btn brand-btn--small"
                  onClick={startRecording}
                >
                  <Circle aria-hidden="true" /> Start recording
                </button>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="recorder__start">
          {recordable ? (
            <button
              type="button"
              className="brand-btn brand-btn--outline"
              disabled={phase.kind === "asking"}
              onClick={() => void turnOnCamera()}
            >
              <Video aria-hidden="true" />{" "}
              {phase.kind === "asking" ? "Waiting for the camera…" : "Turn on camera"}
            </button>
          ) : null}
          <label className="text-btn">
            <Upload aria-hidden="true" /> Upload a video
            <input
              type="file"
              accept="video/webm,video/mp4,video/quicktime"
              className="k-sr"
              onChange={(e) => {
                chooseFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </label>
          {phase.kind === "error" ? (
            <p className="k-field__error" role="alert">
              {phase.message}
            </p>
          ) : null}
          <p className="collect-hint">{hint}</p>
        </div>
      )}
    </div>
  );
}
