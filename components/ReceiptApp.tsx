"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { formatAddress, parseAddress } from "../lib/address";
import { parseReceipt } from "../lib/parse-receipt";
import { SAMPLE_RECEIPTS } from "../lib/sample-places";
import type { LookupResponse, ParsedAddress, Tenant } from "../lib/types";

type Screen = "home" | "working" | "review" | "result";

type ReviewDraft = {
  merchant: string;
  line1: string;
  unit: string;
  city: string;
  region: string;
  postal: string;
  people: string;
  phone: string;
  ocrText: string;
};

const emptyDraft: ReviewDraft = {
  merchant: "",
  line1: "",
  unit: "",
  city: "",
  region: "",
  postal: "",
  people: "",
  phone: "",
  ocrText: "",
};

function safeMapsUrl(url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" && parsed.hostname === "www.google.com" && parsed.pathname.startsWith("/maps")) {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function draftFromReceipt(text: string): ReviewDraft {
  const receipt = parseReceipt(text);
  return {
    merchant: receipt.merchantHint ?? "",
    line1: receipt.address?.line1 ?? "",
    unit: receipt.address?.unit ?? "",
    city: receipt.address?.city ?? "",
    region: receipt.address?.region ?? "",
    postal: receipt.address?.postal ?? "",
    people: receipt.peopleHints.join(", "),
    phone: receipt.phoneHint ?? "",
    ocrText: text,
  };
}

function parsedFromDraft(draft: ReviewDraft): ParsedAddress | null {
  const joined = [draft.line1, draft.unit, [draft.city, draft.region].filter(Boolean).join(", "), draft.postal]
    .filter(Boolean)
    .join(", ");
  return parseAddress(joined) ?? parseAddress(draft.line1);
}

async function fileToCanvas(file: Blob): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not read that photo.");
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = image.data;
  let min = 255;
  let max = 0;
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    min = Math.min(min, gray);
    max = Math.max(max, gray);
  }
  const span = Math.max(1, max - min);
  for (let i = 0; i < data.length; i += 4) {
    const gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const stretched = ((gray - min) / span) * 255;
    const ink = stretched < 150 ? Math.max(0, stretched - 20) : Math.min(255, stretched + 25);
    data[i] = data[i + 1] = data[i + 2] = ink;
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

function renderSampleReceipt(lines: string[]): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = 720;
  canvas.height = 1040;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Could not draw the sample receipt.");
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = "#1d1914";
  ctx.font = "700 36px 'Courier New', monospace";
  ctx.textAlign = "center";
  lines.forEach((line, index) => {
    ctx.fillText(line, canvas.width / 2, 120 + index * 64);
  });
  return canvas;
}

function FrontPhoto({ imageUrl, caption, credit, crop }: { imageUrl: string; caption: string; credit: string; crop: "left" | "right" | null }) {
  const [src, setSrc] = useState(imageUrl);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    setSrc(imageUrl);
    if (!crop) return;
    let cancelled = false;
    const image = new Image();
    image.onload = () => {
      if (cancelled) return;
      const canvas = document.createElement("canvas");
      const width = image.naturalWidth;
      const height = image.naturalHeight;
      const cropWidth = Math.round(width * 0.62);
      const sx = crop === "right" ? width - cropWidth : 0;
      const sy = Math.round(height * 0.12);
      const sh = Math.round(height * 0.78);
      canvas.width = cropWidth;
      canvas.height = sh;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(image, sx, sy, cropWidth, sh, 0, 0, cropWidth, sh);
      setSrc(canvas.toDataURL("image/jpeg", 0.86));
    };
    image.onerror = () => {
      if (!cancelled) setFailed(true);
    };
    image.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [crop, imageUrl]);

  if (failed) return <p className="hint">The front photo could not be loaded. Open Street View to see the building.</p>;
  return (
    <figure className="front-photo">
      <img src={src} alt={caption} />
      <figcaption>
        {caption}
        <span>{credit}</span>
      </figcaption>
    </figure>
  );
}

async function recognize(canvas: HTMLCanvasElement, onProgress: (value: number) => void): Promise<string> {
  const { createWorker } = await import("tesseract.js");
  const worker = await createWorker("eng", 1, {
    logger: (message) => {
      if (message.status === "recognizing text" && typeof message.progress === "number") {
        onProgress(message.progress);
      }
    },
  });
  try {
    const result = await worker.recognize(canvas);
    return result.data.text;
  } finally {
    await worker.terminate();
  }
}

export function ReceiptApp() {
  const cameraRef = useRef<HTMLInputElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const [screen, setScreen] = useState<Screen>("home");
  const [status, setStatus] = useState("Reading the receipt…");
  const [progress, setProgress] = useState(0);
  const [draft, setDraft] = useState<ReviewDraft>(emptyDraft);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<LookupResponse | null>(null);

  const mapsUrl = result ? safeMapsUrl(result.place.mapsUrl) : null;

  const addressPreview = useMemo(() => {
    const parsed = parsedFromDraft(draft);
    return parsed ? formatAddress({ ...parsed, unit: draft.unit || parsed.unit }) : "";
  }, [draft]);

  async function handleImage(file: Blob) {
    setError(null);
    setScreen("working");
    setStatus("Cleaning up the photo…");
    setProgress(0.05);
    try {
      const canvas = await fileToCanvas(file);
      setPreview(canvas.toDataURL("image/jpeg", 0.82));
      setStatus("Reading the address…");
      const text = await recognize(canvas, (value) => setProgress(0.15 + value * 0.8));
      setDraft(draftFromReceipt(text));
      setScreen("review");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read that photo.");
      setScreen("home");
    }
  }

  async function handleSample(id: string) {
    const sample = SAMPLE_RECEIPTS.find((item) => item.id === id);
    if (!sample) return;
    const canvas = renderSampleReceipt(sample.lines);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) {
      setDraft(draftFromReceipt(sample.lines.join("\n")));
      setPreview(canvas.toDataURL("image/png"));
      setScreen("review");
      return;
    }
    await handleImage(blob);
  }

  async function lookup(chosenId?: string) {
    const parsed = parsedFromDraft(draft);
    if (!parsed) {
      setError("Add a street number and street name before looking up the place.");
      return;
    }
    setError(null);
    setScreen("working");
    setStatus(chosenId ? "Opening that place…" : "Finding the place…");
    setProgress(0.4);
    try {
      const response = await fetch("/api/lookup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          addressQuery: formatAddress({ ...parsed, unit: draft.unit || parsed.unit }),
          parsed: { ...parsed, unit: draft.unit || parsed.unit },
          merchantHint: draft.merchant || null,
          phoneHint: draft.phone || null,
          peopleHints: draft.people.split(",").map((item) => item.trim()).filter(Boolean),
          ocrText: draft.ocrText,
          chosenId: chosenId ?? null,
        }),
      });
      const data = (await response.json()) as LookupResponse & { error?: string };
      if (!response.ok) throw new Error(data.error || "Lookup failed.");
      setResult(data);
      setScreen("result");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lookup failed.");
      setScreen("review");
    }
  }

  function startOver() {
    setScreen("home");
    setDraft(emptyDraft);
    setResult(null);
    setPreview(null);
    setError(null);
    setProgress(0);
  }

  return (
    <main className="shell">
      <header className="top">
        <p className="eyebrow">Receipt Place</p>
        <h1>What place is this address?</h1>
        <p className="lede">
          Photograph a receipt. The app reads the address, keeps suites and apartment units, and opens that place in Google Maps.
        </p>
      </header>

      {error ? <p className="error">{error}</p> : null}

      {screen === "home" ? (
        <section className="stack">
          <button className="shutter" type="button" onClick={() => cameraRef.current?.click()}>
            <span>Take a photo</span>
            <small>Point the camera at the address on the receipt</small>
          </button>
          <button className="ghost" type="button" onClick={() => uploadRef.current?.click()}>
            Choose a photo
          </button>
          <button
            className="ghost"
            type="button"
            onClick={() => {
              setDraft(emptyDraft);
              setScreen("review");
            }}
          >
            Type the address
          </button>
          <div className="samples">
            <h2>Try a sample receipt</h2>
            {SAMPLE_RECEIPTS.map((sample) => (
              <button key={sample.id} className="sample" type="button" onClick={() => void handleSample(sample.id)}>
                <strong>{sample.title}</strong>
                <span>{sample.blurb}</span>
              </button>
            ))}
          </div>
          <input
            ref={cameraRef}
            className="hidden"
            type="file"
            accept="image/*"
            capture="environment"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImage(file);
              event.target.value = "";
            }}
          />
          <input
            ref={uploadRef}
            className="hidden"
            type="file"
            accept="image/*"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void handleImage(file);
              event.target.value = "";
            }}
          />
        </section>
      ) : null}

      {screen === "working" ? (
        <section className="card working">
          {preview ? <img src={preview} alt="Receipt being read" /> : null}
          <p>{status}</p>
          <div className="bar">
            <span style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
        </section>
      ) : null}

      {screen === "review" ? (
        <section className="card stack">
          <h2>Check the address</h2>
          <p className="hint">Suites, apartments, and household names stay editable if the photo missed a character.</p>
          {preview ? <img className="thumb" src={preview} alt="Receipt preview" /> : null}
          <label>
            Place name on the receipt
            <input value={draft.merchant} onChange={(event) => setDraft({ ...draft, merchant: event.target.value })} />
          </label>
          <label>
            Street address
            <input value={draft.line1} onChange={(event) => setDraft({ ...draft, line1: event.target.value })} placeholder="88 King Street West" />
          </label>
          <label>
            Suite, unit, or apartment
            <input value={draft.unit} onChange={(event) => setDraft({ ...draft, unit: event.target.value })} placeholder="Suite 1200 or Unit 14B" />
          </label>
          <div className="row">
            <label>
              City
              <input value={draft.city} onChange={(event) => setDraft({ ...draft, city: event.target.value })} />
            </label>
            <label>
              State / province
              <input value={draft.region} onChange={(event) => setDraft({ ...draft, region: event.target.value })} />
            </label>
          </div>
          <label>
            Postal code
            <input value={draft.postal} onChange={(event) => setDraft({ ...draft, postal: event.target.value })} />
          </label>
          <label>
            People named on the receipt
            <input
              value={draft.people}
              onChange={(event) => setDraft({ ...draft, people: event.target.value })}
              placeholder="Jordan Hale, Sam Hale"
            />
          </label>
          {addressPreview ? <p className="preview">{addressPreview}</p> : null}
          <button className="primary" type="button" onClick={() => void lookup()}>
            Find this place
          </button>
          <button className="ghost" type="button" onClick={startOver}>
            Start over
          </button>
        </section>
      ) : null}

      {screen === "result" && result ? (
        <section className="card ticket">
          <p className="eyebrow">
            {result.place.kind === "residence"
              ? "Residence"
              : result.place.kind === "business"
                ? "Business"
                : result.place.kind === "building"
                  ? "Building"
                  : "Place"}
          </p>
          <h2>{result.place.name}</h2>
          {result.place.photo ? (
            <FrontPhoto
              imageUrl={result.place.photo.imageUrl}
              caption={result.place.photo.caption}
              credit={result.place.photo.credit}
              crop={result.place.photo.crop}
            />
          ) : result.place.photoNote ? (
            <p className="hint">{result.place.photoNote}</p>
          ) : null}
          <p className="place-line">{result.place.formattedAddress}</p>
          {result.place.unitLabel ? <p className="unit-pill">{result.place.unitLabel}</p> : null}
          <p>{result.place.summary}</p>
          {result.place.phone ? <p className="meta">Phone {result.place.phone}</p> : null}
          {result.place.household ? (
            <div className="household">
              <strong>{result.place.household.isMultiPersonHome ? "Shared home or unit" : "Household"}</strong>
              <p>{result.place.household.note}</p>
              {result.place.household.peopleOnReceipt.length ? (
                <p>Named on the receipt: {result.place.household.peopleOnReceipt.join(", ")}</p>
              ) : null}
            </div>
          ) : null}
          <ul className="reasons">
            {result.place.matchReasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
          <p className="source">{result.sourceNote}</p>
          {mapsUrl ? (
            <a className="primary maps" href={mapsUrl} target="_blank" rel="noreferrer">
              Open in Google Maps
            </a>
          ) : null}
          {result.place.streetViewUrl && safeMapsUrl(result.place.streetViewUrl) ? (
            <a className="ghost maps" href={safeMapsUrl(result.place.streetViewUrl) ?? undefined} target="_blank" rel="noreferrer">
              Open Street View
            </a>
          ) : null}
          {result.needsChoice || (result.place.building?.tenants.length ?? 0) > 0 ? (
            <div className="tenants">
              <h3>{result.needsChoice ? "Which suite or unit is it?" : "Other places at this building"}</h3>
              {(result.place.building?.tenants ?? result.alternatives).map((tenant: Tenant) => (
                <button key={tenant.id} className="sample" type="button" onClick={() => void lookup(tenant.id)}>
                  <strong>{tenant.name}</strong>
                  <span>{tenant.unit ?? tenant.summary}</span>
                </button>
              ))}
            </div>
          ) : null}
          <button className="ghost" type="button" onClick={() => setScreen("review")}>
            Edit the address
          </button>
          <button className="ghost" type="button" onClick={startOver}>
            Scan another receipt
          </button>
        </section>
      ) : null}
    </main>
  );
}
