"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { supabase } from "@/utils/supabase/client";

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export default function RedeemInvitationPage() {
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [redeemed, setRedeemed] = useState(false);
  const [pending, setPending] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local.");
      return;
    }
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Συνδέσου στον λογαριασμό με το email της πρόσκλησης.");
      const response = await fetch(`${apiUrl}/invitations/redeem`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ token: token.trim() }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok) throw new Error(result?.detail ?? "Δεν ήταν δυνατή η εξαργύρωση της πρόσκλησης.");
      setRedeemed(true);
      setMessage("Η πρόσκληση έγινε αποδεκτή. Έχεις πλέον πρόσβαση στο ξενοδοχείο.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mx-auto max-w-lg space-y-6 rounded-xl border border-slate-200 bg-white p-6">
      <header>
        <p className="text-sm font-medium text-teal-700">ΠΡΟΣΚΛΗΣΗ ΟΜΑΔΑΣ</p>
        <h1 className="mt-2 text-2xl font-semibold">Αποδοχή πρόσκλησης</h1>
        <p className="mt-2 text-sm text-slate-600">Συνδέσου με το email στο οποίο στάλθηκε η πρόσκληση και καταχώρισε τον κωδικό.</p>
      </header>
      <form onSubmit={submit} className="space-y-4">
        <label htmlFor="invitation-token" className="block font-medium">Κωδικός πρόσκλησης</label>
        <textarea id="invitation-token" value={token} onChange={(event) => setToken(event.target.value)} minLength={20} maxLength={200} required rows={3} className="block w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm" />
        {message && <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{message}</p>}
        <button disabled={pending || redeemed} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
          {pending ? "Έλεγχος…" : redeemed ? "Η πρόσκληση έγινε αποδεκτή" : "Αποδοχή πρόσκλησης"}
        </button>
      </form>
      {!redeemed && <p className="text-sm text-slate-600">Δεν είσαι συνδεδεμένος; <Link href="/login" target="_blank" rel="noreferrer" className="text-teal-800 underline">Άνοιξε τη σύνδεση σε νέα καρτέλα</Link> και επέστρεψε εδώ.</p>}
      {redeemed && <div className="flex gap-4 text-sm"><Link href="/tickets" className="text-teal-800 underline">Άνοιγμα αιτημάτων</Link><Link href="/team" className="text-teal-800 underline">Προβολή ομάδας</Link></div>}
    </div>
  );
}
