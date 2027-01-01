/* eslint-disable @next/next/no-img-element -- Local object URL preview; Next Image cannot consume it. */
"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FormField } from "@/components/ui/form-field";

type VerificationUploadFormProps = {
  endpoint: string;
  title: string;
  description: string;
  submitLabel: string;
  successPath: string;
};

export function VerificationUploadForm({ endpoint, title, description, submitLabel, successPath }: VerificationUploadFormProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [message, setMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");
  const [isPending, startTransition] = useTransition();
  const router = useRouter();

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  function submit() {
    if (!file) {
      setErrorMessage("Choose an image before submitting.");
      return;
    }
    setMessage("");
    setErrorMessage("");
    startTransition(async () => {
      const formData = new FormData();
      formData.set("document", file);
      try {
        const response = await fetch(endpoint, { method: "POST", body: formData, cache: "no-store" });
        const result = await response.json() as { message?: string };
        if (!response.ok) {
          setErrorMessage(result.message ?? "We could not submit this image. Please try again.");
          return;
        }
        setMessage(result.message ?? "Your verification request is awaiting review.");
        setFile(null);
        setPreviewUrl(null);
        router.replace(successPath);
      } catch {
        setErrorMessage("We could not reach the verification service. Please try again.");
      }
    });
  }

  return (
    <section className="mt-6 rounded-2xl border border-brand-pale bg-brand-pale/70 p-4 sm:p-5" aria-labelledby={`${endpoint}-title`}>
      <h3 id={`${endpoint}-title`} className="font-semibold text-brand-ink">{title}</h3>
      <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
      <FormField label="Choose an image" htmlFor={`${endpoint}-document`} hint="JPEG, PNG or WebP · 5 MB maximum">
        <input
          id={`${endpoint}-document`}
          accept="image/jpeg,image/png,image/webp"
          className="block min-h-11 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 file:mr-3 file:min-h-8 file:rounded-lg file:border-0 file:bg-brand-pale file:px-3 file:font-semibold file:text-brand-primary-contrast focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
          onChange={(event) => {
            setErrorMessage("");
            setMessage("");
            const selectedFile = event.currentTarget.files?.[0] ?? null;
            setFile(selectedFile);
            setPreviewUrl(selectedFile ? URL.createObjectURL(selectedFile) : null);
          }}
          type="file"
        />
      </FormField>
      {previewUrl && <div className="mt-4 overflow-hidden rounded-xl border border-brand-pale bg-white p-2"><img src={previewUrl} alt="Local preview of the selected verification image" className="max-h-64 w-full rounded-lg object-contain" /></div>}
      <p className="mt-3 text-xs leading-5 text-slate-500">Never upload an Aadhaar card or an image containing unrelated personal details. Local development accepts synthetic test images only; do not use a real student document here.</p>
      {errorMessage && <p className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">{errorMessage}</p>}
      {message && <p className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900" role="status">{message}</p>}
      <Button className="mt-5" disabled={isPending || !file} onClick={submit} type="button">
        {isPending ? <LoaderCircle aria-hidden="true" className="size-4 animate-spin" /> : <Upload aria-hidden="true" className="size-4" />}
        {isPending ? "Submitting securely…" : submitLabel}
      </Button>
    </section>
  );
}
