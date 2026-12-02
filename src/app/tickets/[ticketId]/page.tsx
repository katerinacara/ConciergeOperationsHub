"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

type Ticket = {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const statusLabels: Record<string, string> = {
  NEW: "Νέο", OPEN: "Ανοιχτό", IN_PROGRESS: "Σε εξέλιξη", WAITING: "Σε αναμονή",
  RESOLVED: "Επιλύθηκε", COMPLETED: "Ολοκληρώθηκε", CLOSED: "Κλειστό", CANCELLED: "Ακυρώθηκε",
};
const priorityLabels: Record<string, string> = {
  LOW: "Χαμηλή", NORMAL: "Κανονική", HIGH: "Υψηλή", URGENT: "Επείγουσα",
};

function formatDate(value: string | null) {
  return value ? new Date(value).toLocaleString("el-GR") : "—";
}

export default function TicketDetailsPage() {
  const { ticketId } = useParams<{ ticketId: string }>();
  const [organizationId, setOrganizationId] = useState("");
  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    setOrganizationId(new URLSearchParams(window.location.search).get("organization_id") ?? "");
  }, []);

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
        if (active) setTicket(data);
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTicket();
    return () => { active = false; };
  }, [organizationId, ticketId]);

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <Link href={organizationId ? `/tickets?organization_id=${organizationId}` : "/tickets"} className="text-sm font-medium text-teal-800">
        ← Επιστροφή στα αιτήματα
      </Link>

      {!organizationId ? (
        <p role="status" className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">Λείπει το ξενοδοχείο από τη διεύθυνση. Άνοιξε το αίτημα από τη λίστα.</p>
      ) : loading ? (
        <p role="status" className="py-12 text-center text-slate-600">Φόρτωση αιτήματος…</p>
      ) : message ? (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p role="status">{message}</p>
          {message.includes("Συνδέσου") && <Link href="/login" className="mt-2 inline-block underline">Σύνδεση</Link>}
        </div>
      ) : ticket ? (
        <>
          <header>
            <p className="text-sm font-medium text-teal-700">ΛΕΠΤΟΜΕΡΕΙΕΣ ΑΙΤΗΜΑΤΟΣ</p>
            <h1 className="mt-2 text-3xl font-semibold">{ticket.title}</h1>
          </header>

          <section aria-label="Στοιχεία αιτήματος" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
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
          </section>

          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="text-lg font-semibold">Περιγραφή</h2>
            <p className="mt-3 whitespace-pre-wrap text-slate-700">{ticket.description || "Δεν έχει προστεθεί περιγραφή."}</p>
            <p className="mt-5 text-xs text-slate-500">Δημιουργήθηκε {formatDate(ticket.created_at)}</p>
          </section>
        </>
      ) : null}
    </div>
  );
}
