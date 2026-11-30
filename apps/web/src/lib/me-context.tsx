"use client";

import { createContext, useContext } from "react";
import type { Me } from "@/lib/api";

export const MeContext = createContext<Me | null>(null);
/** null mientras se carga la sesión: el panel se dibuja igual, con placeholders. */
export const useMe = () => useContext(MeContext);
