"use client";

import { Printer } from "lucide-react";
import { GlossyButton } from "@/components/ui/GlassPrimitives";

export function PrintCertificateButton() {
  return (
    <GlossyButton
      variant="emerald"
      onClick={() => window.print()}
      className="print:hidden"
    >
      <Printer className="h-4 w-4" /> Print / Save as PDF
    </GlossyButton>
  );
}
