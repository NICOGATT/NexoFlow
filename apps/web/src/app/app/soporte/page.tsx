"use client";

import { PageTitle } from "@/components/shell";
import { Tickets } from "@/components/tickets";

export default function SupportPage() {
  return (
    <div>
      <PageTitle title="Soporte" subtitle="Pedí cambios, consultá dudas o avisanos si algo no anda. Te respondemos acá." />
      <Tickets />
    </div>
  );
}
