"use client";

import { useRef, useState, useTransition } from "react";
import { CircleCheck, ExternalLink, FileUp } from "lucide-react";
import { FormMessage } from "@/components/dashboard/field";
import { buttonClass } from "@/components/dashboard/ui";
import { DOCUMENTS } from "@/lib/operator-documents";
import { getBrowserClient } from "@/lib/supabase/client";
import { attachOperatorDocument, type FormState } from "../actions";

const TYPES: Record<string, string> = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
};
const MAX_BYTES = 10 * 1024 * 1024; // the operator-documents bucket's limit

export function DocumentUploads({
  operatorId,
  uploaded,
  canUpload,
}: {
  operatorId: string;
  /** Which documents are on file, by kind. */
  uploaded: Record<string, boolean>;
  canUpload: boolean;
}) {
  return (
    <ul className="flex flex-col gap-3">
      {DOCUMENTS.map((doc) => (
        <DocumentRow
          key={doc.kind}
          operatorId={operatorId}
          kind={doc.kind}
          label={doc.label}
          onFile={uploaded[doc.kind]}
          canUpload={canUpload}
        />
      ))}
    </ul>
  );
}

function DocumentRow({
  operatorId,
  kind,
  label,
  onFile,
  canUpload,
}: {
  operatorId: string;
  kind: string;
  label: string;
  onFile: boolean;
  canUpload: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [pending, startTransition] = useTransition();
  const [result, setResult] = useState<FormState>({});

  function upload(file: File) {
    const extension = TYPES[file.type];
    if (!extension) return setResult({ error: "Choose a PDF, JPG, or PNG file." });
    if (file.size > MAX_BYTES) return setResult({ error: "Choose a file under 10 MB." });
    // A random name: the original often carries personal details.
    const path = `${operatorId}/${kind}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${extension}`;
    startTransition(async () => {
      const { error } = await getBrowserClient()
        .storage.from("operator-documents")
        .upload(path, file, { contentType: file.type, upsert: false });
      if (error) return setResult({ error: "The file didn't upload. Try again." });
      setResult(await attachOperatorDocument(kind, path));
    });
  }

  return (
    <li className="flex flex-col gap-2 rounded-xl border border-line p-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-ink">{label}</p>
          <p
            className={`flex items-center gap-1.5 text-sm ${onFile ? "text-primary" : "text-muted"}`}
          >
            {onFile && <CircleCheck className="size-4" aria-hidden />}
            {onFile ? "On file" : "Not uploaded yet"}
          </p>
        </div>
        {onFile && (
          <a
            href={`/operator/documents/${kind}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            View
            <ExternalLink className="size-3.5" aria-hidden />
          </a>
        )}
        {canUpload && (
          <>
            <input
              ref={input}
              type="file"
              accept="application/pdf,image/jpeg,image/png"
              className="sr-only"
              tabIndex={-1}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) upload(file);
              }}
            />
            <button
              type="button"
              disabled={pending}
              onClick={() => input.current?.click()}
              className={buttonClass(onFile ? "secondary" : "primary", "sm")}
            >
              <FileUp className="size-4" aria-hidden />
              {pending ? "Uploading…" : onFile ? "Replace" : "Upload"}
            </button>
          </>
        )}
      </div>
      <FormMessage error={result.error} message={result.message} />
    </li>
  );
}
