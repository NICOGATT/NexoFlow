"use client";

import { motion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "@/components/ui";

export function AuthShell({ title, subtitle, children, aside }: { title: string; subtitle?: ReactNode; children: ReactNode; aside?: ReactNode }) {
  return (
    <div className="relative isolate flex min-h-screen flex-col">
      <div className="grid-bg absolute inset-0 -z-10" />
      <div className="absolute -top-48 left-1/2 -z-10 h-[460px] w-[760px] -translate-x-1/2 rounded-full bg-cyan-500/15 blur-[120px]" />
      <header className="mx-auto flex h-16 w-full max-w-6xl items-center px-5">
        <Link href="/">
          <Logo />
        </Link>
      </header>
      <main className={`mx-auto grid w-full max-w-5xl flex-1 items-center gap-10 px-5 py-10 ${aside ? "lg:grid-cols-[1fr_0.9fr]" : "max-w-md"}`}>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="glass w-full rounded-3xl p-7 sm:p-9"
        >
          <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
          {subtitle && <p className="mt-2 text-mist-200">{subtitle}</p>}
          <div className="mt-7">{children}</div>
        </motion.div>
        {aside && (
          <motion.aside
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
          >
            {aside}
          </motion.aside>
        )}
      </main>
    </div>
  );
}
