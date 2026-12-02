"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ticketCategoryLabels } from "@/utils/ticket-labels";
import { supabase } from "@/utils/supabase/client";

type Organization = {
  organization_id: string;
  organizations: { name: string };
};

type Ticket = {
  id: string;
  title: string;
  description: string | null;
  category: string | null;
  status: string;
  priority: string;
  due_at: string | null;
  created_at: string;
  updated_at: string;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const pageSize = 50;
const filterStatuses = ["NEW", "OPEN", "IN_PROGRESS", "WAITING", "COMPLETED", "CANCELLED"];
const statusLabels: Record<string, string> = {
  NEW: "Νέο",
  OPEN: "Ανοιχτό",
  IN_PROGRESS: "Σε εξέλιξη",
  WAITING: "Σε αναμονή",
  RESOLVED: "Επιλύθηκε",
  COMPLETED: "Ολοκληρώθηκε",
  CLOSED: "Κλειστό",
  CANCELLED: "Ακυρώθηκε",
};
const priorityLabels: Record<string, string> = {
  LOW: "Χαμηλή",
  NORMAL: "Κανονική",
  HIGH: "Υψηλή",
  URGENT: "Επείγουσα",
};

export default function TicketsPage() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [offset, setOffset] = useState(0);
  const [hasNextPage, setHasNextPage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;

    async function loadOrganizations() {
      if (!supabase) {
        setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local.");
        setLoading(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        setMessage("Συνδέσου για να δεις τα αιτήματα.");
        setLoading(false);
        return;
      }

      try {
        const response = await fetch(`${apiUrl}/organizations`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok) throw new Error("Δεν ήταν δυνατή η φόρτωση των ξενοδοχείων.");
        const data: Organization[] = await response.json();
        if (active) {
          setOrganizations(data);
          setOrganizationId(data[0]?.organization_id ?? "");
          if (data.length === 0) setMessage("Δεν υπάρχει ενεργό ξενοδοχείο για τον λογαριασμό.");
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadOrganizations();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!organizationId || !supabase) return;
    let active = true;

    async function loadTickets() {
      setLoading(true);
      setMessage("");
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
        const query = new URLSearchParams({ limit: String(pageSize + 1), offset: String(offset) });
        if (statusFilter) query.set("status", statusFilter);
        if (categoryFilter) query.set("category", categoryFilter);
        const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets?${query}`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.detail ?? "Δεν ήταν δυνατή η φόρτωση των αιτημάτων.");
        }
        const data: Ticket[] = await response.json();
        if (active) {
          setTickets(data.slice(0, pageSize));
          setHasNextPage(data.length > pageSize);
        }
      } catch (error) {
        if (active) {
          setTickets([]);
          setHasNextPage(false);
          setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadTickets();
    return () => { active = false; };
  }, [organizationId, statusFilter, categoryFilter, offset]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header>
        <p className="text-sm font-medium text-teal-700">ΟΡΓΑΝΩΣΗ ΕΡΓΑΣΙΑΣ</p>
        <h1 className="mt-2 text-3xl font-semibold">Αιτήματα</h1>
        <p className="mt-2 text-slate-600">Παρακολούθησε τα αιτήματα και τις εργασίες της ομάδας.</p>
      </header>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-col gap-4 border-b border-slate-200 p-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-semibold">Όλα τα αιτήματα</h2>
            <p className="mt-1 text-sm text-slate-600">Τα πιο πρόσφατα αιτήματα του ξενοδοχείου.</p>
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            {organizations.length > 1 && (
              <label className="text-sm font-medium">
                <span className="sr-only">Ξενοδοχείο</span>
                <select
                  aria-label="Ξενοδοχείο"
                  value={organizationId}
                  onChange={(event) => { setOrganizationId(event.target.value); setOffset(0); }}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {organizations.map((organization) => (
                    <option key={organization.organization_id} value={organization.organization_id}>
                      {organization.organizations.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="text-sm font-medium">
              <span className="sr-only">Φίλτρο κατάστασης</span>
              <select
                aria-label="Φίλτρο κατάστασης"
                value={statusFilter}
                onChange={(event) => { setStatusFilter(event.target.value); setOffset(0); }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2"
              >
                <option value="">Όλες οι καταστάσεις</option>
                {filterStatuses.map((status) => <option key={status} value={status}>{statusLabels[status]}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              <span className="sr-only">Φίλτρο κατηγορίας</span>
              <select aria-label="Φίλτρο κατηγορίας" value={categoryFilter} onChange={(event) => { setCategoryFilter(event.target.value); setOffset(0); }} className="rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">Όλες οι κατηγορίες</option>
                {Object.entries(ticketCategoryLabels).map(([category, label]) => <option key={category} value={category}>{label}</option>)}
              </select>
            </label>
            <Link href="/tickets/new" className="rounded-lg bg-teal-800 px-4 py-2 text-center text-sm font-medium text-white hover:bg-teal-900">
              Νέο αίτημα
            </Link>
          </div>
        </div>

        {loading ? (
          <p role="status" className="px-6 py-12 text-center text-slate-600">Φόρτωση αιτημάτων…</p>
        ) : message ? (
          <div className="px-6 py-12 text-center">
            <p role="status" className="text-slate-700">{message}</p>
            {message.includes("Συνδέσου") && <Link href="/login" className="mt-3 inline-block text-teal-800 underline">Σύνδεση</Link>}
            {message.includes("ξενοδοχείο") && <Link href="/onboarding" className="mt-3 inline-block text-teal-800 underline">Δημιουργία ξενοδοχείου</Link>}
          </div>
        ) : tickets.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <h3 className="font-medium">{offset ? "Δεν υπάρχουν άλλα αιτήματα" : "Δεν υπάρχουν αιτήματα"}</h3>
            <p className="mt-2 text-sm text-slate-600">{statusFilter ? "Δεν βρέθηκαν αιτήματα με αυτή την κατάσταση." : "Δημιούργησε το πρώτο αίτημα για να ξεκινήσει η ομάδα."}</p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {tickets.map((ticket) => (
              <li key={ticket.id} className="flex flex-col gap-3 px-6 py-5 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <h3 className="font-semibold">
                    <Link href={`/tickets/${ticket.id}?organization_id=${organizationId}`} className="hover:text-teal-800 hover:underline">
                      {ticket.title}
                    </Link>
                  </h3>
                  {ticket.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{ticket.description}</p>}
                  {ticket.category && <p className="mt-1 text-sm text-teal-800">{ticketCategoryLabels[ticket.category] ?? ticket.category}</p>}
                  <p className="mt-2 text-xs text-slate-500">
                    Δημιουργήθηκε {new Date(ticket.created_at).toLocaleString("el-GR")}
                    {ticket.due_at && ` · Προθεσμία ${new Date(ticket.due_at).toLocaleString("el-GR")}`}
                  </p>
                </div>
                <div className="flex shrink-0 gap-2 text-xs">
                  <span className="rounded-full bg-teal-50 px-3 py-1 font-medium text-teal-900">{statusLabels[ticket.status] ?? ticket.status}</span>
                  <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-700">{priorityLabels[ticket.priority] ?? ticket.priority}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
        {!loading && !message && (tickets.length > 0 || offset > 0) && (
          <nav aria-label="Σελιδοποίηση αιτημάτων" className="flex items-center justify-between border-t border-slate-200 px-6 py-4">
            <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">
              Προηγούμενα
            </button>
            <span className="text-sm text-slate-600">Σελίδα {offset / pageSize + 1}</span>
            <button type="button" disabled={!hasNextPage} onClick={() => setOffset(offset + pageSize)} className="rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">
              Επόμενα
            </button>
          </nav>
        )}
      </section>
    </div>
  );
}
