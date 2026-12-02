"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

type Organization = { organization_id: string; role: string; organizations: { name: string } };

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const inputClass = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2";

export default function TicketForm() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);

  useEffect(() => {
    let active = true;
    async function loadOrganizations() {
      if (!supabase) { setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local."); return; }
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setMessage("Συνδέσου για να δημιουργήσεις αίτημα."); return; }
      const response = await fetch(`${apiUrl}/organizations`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      if (!response.ok) { setMessage("Δεν ήταν δυνατή η φόρτωση των ξενοδοχείων."); return; }
      const data: Organization[] = await response.json();
      if (active) {
        setOrganizations(data);
        setOrganizationId(data[0]?.organization_id ?? "");
        if (data.length === 0) setMessage("Δεν υπάρχει ενεργό ξενοδοχείο για τον λογαριασμό.");
      }
    }
    void loadOrganizations();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase || !organizationId) { setMessage("Δεν υπάρχει ενεργό ξενοδοχείο για τον λογαριασμό."); return; }
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) { setMessage("Η σύνδεση έληξε. Συνδέσου ξανά."); return; }
    const form = new FormData(event.currentTarget);
    const dueAt = String(form.get("dueAt") ?? "");
    setPending(true);
    setMessage("");
    const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.get("title"),
        description: form.get("description") || null,
        priority: form.get("priority"),
        source_type: form.get("source") === "MANUAL" ? "FRONT_DESK" : form.get("source"),
        due_at: dueAt ? new Date(dueAt).toISOString() : null,
      }),
    });
    setPending(false);
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      setMessage(result?.detail ?? "Δεν ήταν δυνατή η αποθήκευση του αιτήματος.");
      return;
    }
    setMessage("Το αίτημα δημιουργήθηκε.");
    event.currentTarget.reset();
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <header>
        <Link href="/tickets" className="text-sm font-medium text-teal-800">← Επιστροφή στα αιτήματα</Link>
        <h1 className="mt-4 text-3xl font-semibold">Νέο αίτημα</h1>
        <p className="mt-2 text-slate-600">Κατέγραψε τι χρειάζεται να γίνει για τον επισκέπτη.</p>
      </header>
      <form onSubmit={submit} className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        {organizations.length > 1 && <div>
          <label htmlFor="organization" className="font-medium">Ξενοδοχείο</label>
          <select id="organization" value={organizationId} onChange={(e) => setOrganizationId(e.target.value)} className={inputClass}>
            {organizations.map((org) => <option key={org.organization_id} value={org.organization_id}>{org.organizations.name}</option>)}
          </select>
        </div>}
        <div>
          <label htmlFor="title" className="font-medium">Τίτλος αιτήματος</label>
          <input id="title" name="title" required maxLength={200} className={inputClass} placeholder="Για παράδειγμα: Επιπλέον πετσέτες στο δωμάτιο" />
        </div>
        <div>
          <label htmlFor="description" className="font-medium">Περιγραφή</label>
          <textarea id="description" name="description" rows={4} maxLength={10000} className={inputClass} />
        </div>
        <div className="grid gap-5 sm:grid-cols-2">
          <div>
            <label htmlFor="priority" className="font-medium">Προτεραιότητα</label>
            <select id="priority" name="priority" defaultValue="NORMAL" className={inputClass}>
              <option value="LOW">Χαμηλή</option><option value="NORMAL">Κανονική</option><option value="HIGH">Υψηλή</option><option value="URGENT">Επείγουσα</option>
            </select>
          </div>
          <div>
            <label htmlFor="dueAt" className="font-medium">Προθεσμία</label>
            <input id="dueAt" name="dueAt" type="datetime-local" className={inputClass} />
          </div>
        </div>
        <div>
          <label htmlFor="source" className="font-medium">Πηγή αιτήματος</label>
          <select id="source" name="source" defaultValue="MANUAL" className={inputClass}>
            <option value="MANUAL">Προφορικά ή από εργαζόμενο</option><option value="PHONE">Τηλέφωνο</option><option value="EMAIL">Email</option><option value="WHATSAPP">WhatsApp</option><option value="OTHER">Άλλη πηγή</option>
          </select>
        </div>
        {message && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{message} {message.includes("Συνδέσου") && <Link href="/login" className="underline">Σύνδεση</Link>} {message.includes("ξενοδοχείο") && <Link href="/onboarding" className="underline">Δημιουργία ξενοδοχείου</Link>}</p>}
        <button type="submit" disabled={pending || !organizationId} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
          {pending ? "Αποθήκευση…" : "Αποθήκευση αιτήματος"}
        </button>
      </form>
    </div>
  );
}
