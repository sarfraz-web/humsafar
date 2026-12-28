"use client";
import { Copy } from "@/components/language";

import { useEffect, useState } from "react";

type Detector = new (options: { formats: string[] }) => {
  detect(image: ImageBitmap): Promise<{ rawValue: string }[]>;
};

export function BoardingInput({ className }: { className: string }) {
  const [code, setCode] = useState("");
  const [supported, canScan] = useState(false);
  const [message, report] = useState("");
  useEffect(() => {
    const frame = requestAnimationFrame(() =>
      canScan("BarcodeDetector" in window && "createImageBitmap" in window),
    );
    return () => cancelAnimationFrame(frame);
  }, []);
  async function scan(file: File) {
    setCode("");
    report("Reading ticket...");
    try {
      if (!file.type.startsWith("image/") || file.size > 8 * 1024 * 1024)
        throw Error();
      const reader = new (
        window as Window & typeof globalThis & { BarcodeDetector: Detector }
      ).BarcodeDetector({ formats: ["qr_code"] });
      const image = await createImageBitmap(file, { resizeWidth: 1100 });
      try {
        const results = await reader.detect(image);
        if (results.length !== 1 || !/^\d{6}$/.test(results[0].rawValue))
          throw Error();
        setCode(results[0].rawValue);
        report("Check the passenger and confirm pickup.");
      } finally {
        image.close();
      }
    } catch {
      report("Could not read this ticket. Enter the six digits instead.");
    }
  }
  return (
    <>
      <label>
        <Copy text={"Passenger boarding code"} />
        <input
          name="code"
          autoComplete="off"
          className={className}
          required
          inputMode="numeric"
          pattern="[0-9]{6}"
          maxLength={6}
          value={code}
          onChange={(e) => {
            setCode(e.target.value);
            report("");
          }}
        />
      </label>
      {supported && (
        <label>
          <Copy text={"Scan ticket on this device"} />
          <input
            className="my-2 block w-full min-w-0 text-sm"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) void scan(file);
            }}
          />
        </label>
      )}
      {message && (
        <p role="status">
          <Copy text={message} />
        </p>
      )}
    </>
  );
}
