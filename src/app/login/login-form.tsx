"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { supabase } from "@/utils/supabase/client";

export default function LoginForm() {
  const [signup, setSignup] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local.");
      return;
    }
    const form = new FormData(event.currentTarget);
    const displayName = String(form.get("displayName") ?? "").trim();
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setPending(true);
    setMessage("");
    try {
      const result = signup
        ? await supabase.auth.signUp({ email, password, options: { data: { display_name: displayName } } })
        : await supabase.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      setMessage(
        signup && !result.data.session
          ? "Έλεγξε το email σου για επιβεβαίωση λογαριασμού."
          : "Συνδέθηκες. Μπορείς τώρα να ανοίξεις τα αιτήματα.",
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η σύνδεση.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      <header>
        <h1 className="text-2xl font-semibold">{signup ? "Δημιουργία λογαριασμού" : "Σύνδεση"}</h1>
        <p className="mt-2 text-sm text-slate-600">Hotel Concierge Operations Hub</p>
      </header>
      <form onSubmit={submit} className="space-y-4">
        {signup && <div>
          <label htmlFor="displayName" className="font-medium">Ονοματεπώνυμο</label>
          <input id="displayName" name="displayName" type="text" autoComplete="name" maxLength={120} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </div>}
        <div>
          <label htmlFor="email" className="font-medium">Email</label>
          <input id="email" name="email" type="email" autoComplete="email" required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        <div>
          <label htmlFor="password" className="font-medium">Κωδικός</label>
          <input id="password" name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={8} required className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" />
        </div>
        {message && <p role="status" className="text-sm text-slate-700">{message}</p>}
        <button disabled={pending} className="w-full rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
          {pending ? "Περίμενε…" : signup ? "Εγγραφή" : "Σύνδεση"}
        </button>
      </form>
      <button type="button" onClick={() => { setSignup(!signup); setMessage(""); }} className="text-sm text-teal-800 underline">
        {signup ? "Έχεις ήδη λογαριασμό; Σύνδεση" : "Νέος χρήστης; Δημιουργία λογαριασμού"}
      </button>
      <p><Link href="/tickets" className="text-sm text-teal-800 underline">Επιστροφή στα αιτήματα</Link></p>
      <p><Link href="/invitations/redeem" className="text-sm text-teal-800 underline">Έχεις κωδικό πρόσκλησης; Αποδοχή πρόσκλησης</Link></p>
      <p><Link href="/onboarding" className="text-sm text-teal-800 underline">Δημιουργία ξενοδοχείου</Link></p>
    </div>
  );
}
