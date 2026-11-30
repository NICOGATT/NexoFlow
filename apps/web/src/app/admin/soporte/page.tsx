"use client";

import { PageTitle } from "@/components/shell";
import { Tickets } from "@/components/tickets";

export default function AdminSupportPage() {
  return (
    <div>
      <PageTitle title="Soporte" subtitle="Pedidos de todos los clientes." />
      <Tickets admin />
    </div>
  );
}
