"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Input } from "@/components/ui";

// A centered popup for the camera view -- same convention as
// ScheduleGrid's local Modal (coach/schedule/ScheduleGrid.tsx).
function Modal({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-white p-4 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

// Live camera barcode scanning via @zxing/browser (pure JS, works on any
// browser with getUserMedia -- unlike the native BarcodeDetector API,
// which isn't supported everywhere clients' phones run). Always shows a
// manual-entry fallback alongside the camera, not just on error, since a
// damaged/blurry barcode or a camera that won't focus is common enough
// that typing the number is sometimes just faster.
export function BarcodeScanner({
  onDetected,
  onClose,
}: {
  onDetected: (barcode: string) => void;
  onClose: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualBarcode, setManualBarcode] = useState("");

  useEffect(() => {
    let stopped = false;
    let controls: { stop: () => void } | null = null;

    (async () => {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        if (!videoRef.current) return;
        const result = await reader.decodeFromVideoDevice(
          undefined,
          videoRef.current,
          (result) => {
            if (result && !stopped) {
              stopped = true;
              controls?.stop();
              onDetected(result.getText());
            }
          }
        );
        controls = result;
        if (stopped) controls.stop();
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? "Couldn't access the camera -- check your browser's camera permission, or just type the barcode below."
            : "Camera scanning isn't available -- type the barcode below instead."
        );
      }
    })();

    return () => {
      stopped = true;
      controls?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function submitManual(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = manualBarcode.trim();
    if (trimmed) onDetected(trimmed);
  }

  return (
    <Modal onClose={onClose}>
      <div className="space-y-3">
        <p className="text-sm font-medium text-ink">Scan a barcode</p>
        {cameraError ? (
          <p className="text-xs text-pink">{cameraError}</p>
        ) : (
          <div className="overflow-hidden rounded-xl bg-black">
            {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
            <video ref={videoRef} className="aspect-[4/3] w-full object-cover" muted playsInline />
          </div>
        )}
        <form onSubmit={submitManual} className="flex items-end gap-2">
          <div className="flex-1">
            <label className="mb-1 block text-xs font-medium text-ink">
              Or type the barcode number
            </label>
            <Input
              value={manualBarcode}
              onChange={(e) => setManualBarcode(e.target.value)}
              inputMode="numeric"
              placeholder="e.g. 041570081042"
            />
          </div>
          <Button type="submit" variant="secondary">
            Look up
          </Button>
        </form>
        <Button type="button" variant="secondary" className="w-full" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Modal>
  );
}
