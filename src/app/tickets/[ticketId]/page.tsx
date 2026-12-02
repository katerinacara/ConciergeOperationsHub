"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { FormEvent, use, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";
import { ticketCategoryLabels } from "@/utils/ticket-labels";
import TicketCollaboration from "./ticket-collaboration";

type Ticket = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  category: string | null;
  due_at: string | null;
  created_at: string;
  updated_at: string;
  assigned_user_id: string | null;
  assigned_department_id: string | null;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const statusLabels: Record<string, string> = {
  NEW: "Νέο", OPEN: "Ανοιχτό", IN_PROGRESS: "Σε εξέλιξη", WAITING: "Σε αναμονή",
  RESOLVED: "Επιλύθηκε", COMPLETED: "Ολοκληρώθηκε", CLOSED: "Κλειστό", CANCELLED: "Ακυρώθηκε",
};
const priorityLabels: Record<string, string> = {
  LOW: "Χαμηλή", NORMAL: "Κανονική", HIGH: "Υψηλή", URGENT: "Επείγουσα",
};
const statuses = ["NEW", "OPEN", "IN_PROGRESS", "WAITING", "COMPLETED", "CANCELLED"];

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("el-GR") : "—";
}

export default function TicketDetailsPage({ searchParams }: { searchParams: Promise<{ organization_id?: string | string[] }> }) {
  const { ticketId } = useParams<{ ticketId: string }>();
  const { organization_id: organizationIdValue } = use(searchParams);
  const organizationId = Array.isArray(organizationIdValue) ? organizationIdValue[0] ?? "" : organizationIdValue ?? "";
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [nextStatus, setNextStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!organizationId) return;
    let active = true;

    async function loadTicket() {
      if (!supabase) {
        setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local.");
        setLoading(false);
        return;
      }

      setLoading(true);
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις το αίτημα.");
        const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets/${ticketId}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.detail ?? "Δεν ήταν δυνατή η φόρτωση του αιτήματος.");
        }
        const data: Ticket = await response.json();
        if (active) {
          setTicket(data);
          setNextStatus(data.status);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTicket();
    return () => { active = false; };
  }, [organizationId, ticketId]);

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ticket || !organizationId || !supabase) return;
    const { data: { session } } = await supabase.auth.getSession();
    if (!session) {
      setMessage("Η σύνδεση έληξε. Συνδέσου ξανά.");
      return;
    }

    setSaving(true);
    setMessage("");
    try {
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets/${ticketId}/status`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.detail ?? "Δεν ήταν δυνατή η αλλαγή κατάστασης.");
      }
      const updated: Ticket = await response.json();
      setTicket(updated);
      setNextStatus(updated.status);
      setMessage("Η κατάσταση ενημερώθηκε.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href={organizationId ? `/tickets?organization_id=${organizationId}` : "/tickets"} className="text-sm font-medium text-teal-800">
        ← Επιστροφή στα αιτήματα
      </Link>

      {!organizationId ? (
        <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">Λείπει το ξενοδοχείο από τη διεύθυνση. Άνοιξε το αίτημα από τη λίστα.</p>
      ) : loading ? (
        <p role="status" className="py-12 text-center text-slate-600">Φόρτωση αιτήματος…</p>
      ) : ticket ? (
        <>
          <header>
            <p className="text-sm font-medium text-teal-700">ΛΕΠΤΟΜΕΡΕΙΕΣ ΑΙΤΗΜΑΤΟΣ</p>
            <h1 className="mt-2 text-3xl font-semibold">{ticket.title}</h1>
          </header>

          <section aria-label="Στοιχεία αιτήματος" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-medium text-slate-700">Κατάσταση</h2>
              <p className="mt-3">{statusLabels[ticket.status] ?? ticket.status}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-medium text-slate-700">Προτεραιότητα</h2>
              <p className="mt-3">{priorityLabels[ticket.priority] ?? ticket.priority}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-medium text-slate-700">Προθεσμία</h2>
              <p className="mt-3">{formatDate(ticket.due_at)}</p>
            </article>
            <article className="rounded-xl border border-slate-200 bg-white p-5">
              <h2 className="font-medium text-slate-700">Κατηγορία</h2>
              <p className="mt-3">{ticket.category ? ticketCategoryLabels[ticket.category] ?? ticket.category : "—"}</p>
            </article>
          </section>

          <form onSubmit={saveStatus} className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-end sm:justify-between">
            <label htmlFor="ticket-status" className="font-medium">
              Αλλαγή κατάστασης
              <select id="ticket-status" value={nextStatus} onChange={(event) => setNextStatus(event.target.value)} className="mt-2 block rounded-lg border border-slate-300 bg-white px-3 py-2">
                {statuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
              </select>
            </label>
            <button type="submit" disabled={saving || nextStatus === ticket.status} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
              {saving ? "Αποθήκευση…" : "Ενημέρωση κατάστασης"}
            </button>
          </form>
          {message && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{message} {message.includes("Συνδέσου") && <Link href="/login" className="underline">Σύνδεση</Link>}</p>}

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Περιγραφή</h2>
            <p className="mt-3 whitespace-pre-wrap text-slate-700">{ticket.description || "Δεν έχει προστεθεί περιγραφή."}</p>
            <p className="mt-5 text-xs text-slate-500">Δημιουργήθηκε {formatDate(ticket.created_at)}</p>
          </section>

          <TicketCollaboration
            organizationId={organizationId}
            ticketId={ticket.id}
            updatedAt={ticket.updated_at}
            assignment={{
              assigned_user_id: ticket.assigned_user_id,
              assigned_department_id: ticket.assigned_department_id,
            }}
            onAssignmentUpdated={(assignment) => setTicket((current) => current ? { ...current, ...assignment } : current)}
          />
        </>
      ) : (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p role="status">{message || "Δεν βρέθηκε το αίτημα."}</p>
          {message.includes("Συνδέσου") && <Link href="/login" className="mt-2 inline-block underline">Σύνδεση</Link>}
        </div>
      )}
    </div>
  );
}
