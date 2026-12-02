"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/utils/supabase/client";

type Organization = { organization_id: string; organizations: { name: string } };
type Handover = { id: string; summary: string; author_membership_id: string; created_at: string; ticket_ids?: string[] };
type Member = { membership_id?: string; user_id: string; role: string; email?: string | null; display_name?: string | null };

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

export default function HandoversClient() {
  const router = useRouter();
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [summary, setSummary] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function loadOrganizations() {
      if (!supabase) { setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local."); setLoading(false); return; }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις τις παραδόσεις βάρδιας.");
        const response = await fetch(`${apiUrl}/organizations`, { headers: { Authorization: `Bearer ${session.access_token}` } });
        if (!response.ok) throw new Error("Δεν ήταν δυνατή η φόρτωση των ξενοδοχείων.");
        const data: Organization[] = await response.json();
        if (active) {
          setOrganizations(data);
          setOrganizationId(data[0]?.organization_id ?? "");
          if (!data.length) setMessage("Δεν υπάρχει ενεργό ξενοδοχείο για τον λογαριασμό.");
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
      } finally { if (active) setLoading(false); }
    }
    void loadOrganizations();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!organizationId || !supabase) return;
    let active = true;
    async function loadHandovers() {
      setLoading(true);
      setMessage("");
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [response, membersResponse] = await Promise.all([
          fetch(`${apiUrl}/organizations/${organizationId}/handovers?limit=50`, { headers }),
          fetch(`${apiUrl}/organizations/${organizationId}/members`, { headers }),
        ]);
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.detail ?? "Δεν ήταν δυνατή η φόρτωση των handovers.");
        }
        const data: Handover[] = await response.json();
        const memberRows: Member[] = membersResponse.ok ? await membersResponse.json().catch(() => []) : [];
        if (active) { setHandovers(data); setMembers(memberRows); }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
      } finally { if (active) setLoading(false); }
    }
    void loadHandovers();
    return () => { active = false; };
  }, [organizationId]);

  const memberNames = new Map(members.flatMap((member) => member.membership_id
    ? [[member.membership_id, member.display_name || member.email || member.user_id.slice(0, 8)] as const]
    : []));

  async function createHandover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!summary.trim() || !organizationId || !supabase) return;
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/handovers`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.detail ?? "Δεν ήταν δυνατή η δημιουργία του handover.");
      }
      const created: Handover = await response.json();
      router.push(`/handovers/${created.id}?organization_id=${organizationId}`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
    } finally { setPending(false); }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-teal-700">ΣΥΝΕΧΕΙΑ ΟΜΑΔΑΣ</p>
          <h1 className="mt-2 text-3xl font-semibold">Παράδοση βάρδιας</h1>
          <p className="mt-2 text-slate-600">Κατέγραψε τι πρέπει να γνωρίζει η επόμενη βάρδια.</p>
        </div>
        {organizations.length > 1 && <label className="text-sm font-medium">Ξενοδοχείο
          <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
            {organizations.map((org) => <option key={org.organization_id} value={org.organization_id}>{org.organizations.name}</option>)}
          </select>
        </label>}
      </header>

      <form onSubmit={createHandover} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <label htmlFor="handover-summary" className="text-lg font-semibold">Νέα παράδοση</label>
        <textarea id="handover-summary" value={summary} onChange={(event) => setSummary(event.target.value)} rows={4} maxLength={10000} required placeholder="Σημειώσεις για την επόμενη βάρδια…" className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
        <button type="submit" disabled={pending || !organizationId || !summary.trim()} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
          {pending ? "Αποθήκευση…" : "Δημιουργία παράδοσης"}
        </button>
      </form>

      {message && <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p role="status">{message}</p>{message.includes("Συνδέσου") && <Link href="/login" className="mt-2 inline-block underline">Σύνδεση</Link>}</div>}

      <section className="rounded-xl border border-slate-200 bg-white">
        <h2 className="border-b border-slate-200 p-6 text-lg font-semibold">Πρόσφατες παραδόσεις</h2>
        {loading ? <p role="status" className="px-6 py-10 text-center text-slate-500">Φόρτωση…</p> : handovers.length ? (
          <ul className="divide-y divide-slate-200">
            {handovers.map((handover) => (
              <li key={handover.id} className="px-6 py-5">
                <Link href={`/handovers/${handover.id}?organization_id=${organizationId}`} className="font-medium text-teal-900 hover:underline">{handover.summary.slice(0, 120)}{handover.summary.length > 120 ? "…" : ""}</Link>
                <p className="mt-2 text-xs text-slate-500">{new Date(handover.created_at).toLocaleString("el-GR")} · {memberNames.get(handover.author_membership_id) ?? "Μέλος ομάδας"}</p>
              </li>
            ))}
          </ul>
        ) : <p className="px-6 py-10 text-center text-sm text-slate-600">Δεν υπάρχουν παραδόσεις βάρδιας ακόμη.</p>}
      </section>
    </div>
  );
}
