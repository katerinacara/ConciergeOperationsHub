"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { supabase } from "@/utils/supabase/client";

export default function OnboardingPage() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) { setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local."); return; }
    const form = new FormData(event.currentTarget);
    const name = String(form.get("organizationName")).trim();
    const displayName = String(form.get("displayName")).trim();
    const schema = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA ?? "current";
    setPending(true);
    const result = schema === "legacy"
      ? await supabase.rpc("create_organization_for_current_user", {
          p_organization_name: name,
          p_organization_slug: crypto.randomUUID(),
          p_display_name: displayName,
        })
      : await supabase.rpc("create_organization", { organization_name: name });
    setPending(false);
    setMessage(result.error ? result.error.message : "Το ξενοδοχείο δημιουργήθηκε. Μπορείς να συνεχίσεις στα αιτήματα.");
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      <header><h1 className="text-2xl font-semibold">Καταχώριση ξενοδοχείου</h1><p className="mt-2 text-slate-600">Ο λογαριασμός σου θα γίνει Owner του ξενοδοχείου.</p></header>
      <form onSubmit={submit} className="space-y-4">
        <div><label htmlFor="organizationName" className="font-medium">Όνομα ξενοδοχείου</label><input id="organizationName" name="organizationName" required maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></div>
        {process.env.NEXT_PUBLIC_SUPABASE_SCHEMA === "legacy" && <div><label htmlFor="displayName" className="font-medium">Το όνομά σου</label><input id="displayName" name="displayName" required maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" /></div>}
        {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
        <button disabled={pending} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">{pending ? "Αποθήκευση…" : "Δημιουργία ξενοδοχείου"}</button>
      </form>
      <Link href="/login" className="text-sm text-teal-800 underline">Σύνδεση</Link>
    </div>
  );
}
