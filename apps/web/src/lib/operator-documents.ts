import type { OperatorDocument } from "@akyatph/schemas";

// The papers an operator uploads for verification, each stored in its own column of
// operators as a path in the private operator-documents bucket (<operator_id>/<file>).
export const DOCUMENTS: {
  kind: OperatorDocument;
  column: "dot_accreditation_file" | "mayors_permit_file" | "business_registration_file";
  label: string;
}[] = [
  { kind: "dot_accreditation", column: "dot_accreditation_file", label: "DOT accreditation" },
  { kind: "mayors_permit", column: "mayors_permit_file", label: "Mayor's permit" },
  {
    kind: "business_registration",
    column: "business_registration_file",
    label: "DTI or SEC registration",
  },
];

export function documentFor(kind: string) {
  return DOCUMENTS.find((d) => d.kind === kind);
}
