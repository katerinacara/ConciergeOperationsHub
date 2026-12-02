"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

type Handover = { id: string; summary: string; author_membership_id: string; created_at: string; ticket_ids: string[] };
type Ticket = { id: string; title: string; status: string; priority: string; created_at: string };
type Member = { membership_id?: string; user_id: string; role: string; email?: string | null; display_name?: string | null };

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.detail ?? "Η ενέργεια δεν ολοκληρώθηκε.");
  }
  return response.json();
}

export default function HandoverDetailClient({ organizationId }: { organizationId: string }) {
  const { handoverId } = useParams<{ handoverId: string }>();
  const [handover, setHandover] = useState<Handover | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [summary, setSummary] = useState("");
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!organizationId || !supabase) return;
    let active = true;
    async function loadDetail() {
      setLoading(true);
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις την παράδοση.");
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [handoverResponse, ticketResponse, memberResponse] = await Promise.all([
          fetch(`${apiUrl}/organizations/${organizationId}/handovers/${handoverId}`, { headers }),
          fetch(`${apiUrl}/organizations/${organizationId}/tickets?limit=100`, { headers }),
          fetch(`${apiUrl}/organizations/${organizationId}/members`, { headers }),
        ]);
        const [handoverData, ticketData] = await Promise.all([
          parseResponse<Handover>(handoverResponse),
          parseResponse<Ticket[]>(ticketResponse),
        ]);
        const memberRows: Member[] = memberResponse.ok ? await memberResponse.json().catch(() => []) : [];
        if (active) {
          setHandover(handoverData);
          setSummary(handoverData.summary);
          setTickets(ticketData);
          setMembers(memberRows);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση της παράδοσης.");
      } finally { if (active) setLoading(false); }
    }
    void loadDetail();
    return () => { active = false; };
  }, [organizationId, handoverId]);

  async function saveSummary(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || !supabase || !handover) return;
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/handovers/${handoverId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ summary }),
      });
      const updated = await parseResponse<Handover>(response);
      setHandover({ ...handover, summary: updated.summary });
      setMessage("Η παράδοση ενημερώθηκε.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η ενημέρωση.");
    } finally { setPending(false); }
  }

  async function attachTickets(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || !supabase || !handover || !selectedTicketIds.length) return;
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/handovers/${handoverId}/tickets`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ ticket_ids: selectedTicketIds }),
      });
      const createdLinks = await parseResponse<{ ticket_id: string }[]>(response);
      const addedIds = createdLinks.map((item) => item.ticket_id);
      setHandover({ ...handover, ticket_ids: [...new Set([...handover.ticket_ids, ...addedIds])] });
      setSelectedTicketIds([]);
      setMessage(addedIds.length ? "Τα αιτήματα προστέθηκαν στην παράδοση." : "Τα επιλεγμένα αιτήματα υπάρχουν ήδη στην παράδοση.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η σύνδεση των αιτημάτων.");
    } finally { setPending(false); }
  }

  const linkedTickets = (handover?.ticket_ids ?? []).map((id) => tickets.find((ticket) => ticket.id === id) ?? { id, title: `Αίτημα ${id.slice(0, 8)}`, status: "", priority: "", created_at: "" });
  const availableTickets = tickets.filter((ticket) => !handover?.ticket_ids.includes(ticket.id));
  const author = members.find((member) => member.membership_id === handover?.author_membership_id);
  const authorLabel = author?.display_name || author?.email || "Μέλος ομάδας";

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <Link href={organizationId ? `/handovers?organization_id=${organizationId}` : "/handovers"} className="text-sm font-medium text-teal-800">← Επιστροφή στις παραδόσεις</Link>
      {!organizationId ? (
        <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">Λείπει το ξενοδοχείο από τη διεύθυνση. Άνοιξε την παράδοση από τη λίστα.</p>
      ) : loading ? (
        <p role="status" className="py-12 text-center text-slate-600">Φόρτωση παράδοσης…</p>
      ) : handover ? (
        <>
          <header>
            <p className="text-sm font-medium text-teal-700">ΠΑΡΑΔΟΣΗ ΒΑΡΔΙΑΣ</p>
            <h1 className="mt-2 text-3xl font-semibold">Λεπτομέρειες παράδοσης</h1>
            <p className="mt-2 text-sm text-slate-500">Δημιουργήθηκε {new Date(handover.created_at).toLocaleString("el-GR")} · {authorLabel}</p>
          </header>

          <form onSubmit={saveSummary} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <label htmlFor="handover-summary" className="font-medium">Σημειώσεις για την επόμενη βάρδια</label>
            <textarea id="handover-summary" value={summary} onChange={(event) => setSummary(event.target.value)} rows={6} maxLength={10000} required className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" disabled={pending || !summary.trim() || summary === handover.summary} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">Αποθήκευση σημειώσεων</button>
          </form>

          <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
            <div>
              <h2 className="text-lg font-semibold">Σχετικά αιτήματα</h2>
              <p className="mt-1 text-sm text-slate-600">Σύνδεσε τα αιτήματα που πρέπει να συνεχίσει η επόμενη βάρδια.</p>
            </div>
            {linkedTickets.length ? <ul className="divide-y divide-slate-200">
              {linkedTickets.map((ticket) => <li key={ticket.id} className="py-3"><Link href={`/tickets/${ticket.id}?organization_id=${organizationId}`} className="font-medium text-teal-900 hover:underline">{ticket.title}</Link>{ticket.status && <span className="ml-3 text-xs text-slate-500">{ticket.status}</span>}</li>)}
            </ul> : <p className="text-sm text-slate-500">Δεν έχουν συνδεθεί αιτήματα.</p>}

            {availableTickets.length > 0 && <form onSubmit={attachTickets} className="space-y-3 border-t border-slate-200 pt-4">
              <fieldset>
                <legend className="font-medium">Προσθήκη αιτημάτων</legend>
                <div className="mt-3 max-h-64 space-y-2 overflow-y-auto">
                  {availableTickets.map((ticket) => <label key={ticket.id} className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm">
                    <input type="checkbox" checked={selectedTicketIds.includes(ticket.id)} onChange={(event) => setSelectedTicketIds((current) => event.target.checked ? [...current, ticket.id] : current.filter((id) => id !== ticket.id))} className="mt-1" />
                    <span><span className="font-medium">{ticket.title}</span><span className="mt-1 block text-xs text-slate-500">{ticket.status} · {ticket.priority}</span></span>
                  </label>)}
                </div>
              </fieldset>
              <button type="submit" disabled={pending || !selectedTicketIds.length} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">Σύνδεση επιλεγμένων</button>
            </form>}
          </section>
        </>
      ) : <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">{message || "Δεν βρέθηκε η παράδοση."}</p>}
      {message && handover && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{message}</p>}
    </div>
  );
}
