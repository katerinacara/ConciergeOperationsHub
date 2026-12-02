"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";
import { ticketCategoryLabels } from "@/utils/ticket-labels";

type Organization = {
  organization_id: string;
  organizations: { name: string };
};

type RecentTicket = {
  id: string;
  title: string;
  status: string;
  priority: string;
  category: string | null;
  due_at: string | null;
  created_at: string;
};

type DashboardSummary = {
  open_count: number;
  overdue_count: number;
  waiting_count: number;
  recent_tickets: RecentTicket[];
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const statusLabels: Record<string, string> = {
  NEW: "Νέο", OPEN: "Ανοιχτό", IN_PROGRESS: "Σε εξέλιξη", WAITING: "Σε αναμονή",
  COMPLETED: "Ολοκληρώθηκε", CANCELLED: "Ακυρώθηκε",
};

export default function Home() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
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

      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις την επισκόπηση.");
        const response = await fetch(`${apiUrl}/organizations`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok) throw new Error("Δεν ήταν δυνατή η φόρτωση των ξενοδοχείων.");
        const data: Organization[] = await response.json();
        if (active) {
          setOrganizations(data);
          setOrganizationId(data[0]?.organization_id ?? "");
          if (!data.length) setMessage("Δεν υπάρχει ενεργό ξενοδοχείο για τον λογαριασμό.");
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

    async function loadSummary() {
      setLoading(true);
      setMessage("");
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
        const response = await fetch(`${apiUrl}/organizations/${organizationId}/dashboard/summary`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok) {
          const result = await response.json().catch(() => null);
          throw new Error(result?.detail ?? "Δεν ήταν δυνατή η φόρτωση της επισκόπησης.");
        }
        const data: DashboardSummary = await response.json();
        if (active) setSummary(data);
      } catch (error) {
        if (active) {
          setSummary(null);
          setMessage(error instanceof Error ? error.message : "Παρουσιάστηκε σφάλμα.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadSummary();
    return () => { active = false; };
  }, [organizationId]);

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-teal-700">ΞΕΝΟΔΟΧΕΙΑΚΕΣ ΛΕΙΤΟΥΡΓΙΕΣ</p>
          <h1 className="mt-2 text-3xl font-semibold">Επισκόπηση</h1>
          <p className="mt-2 text-slate-600">Δες τι χρειάζεται προσοχή στην ομάδα σου.</p>
        </div>
        {organizations.length > 1 && (
          <label className="text-sm font-medium">
            Ξενοδοχείο
            <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
              {organizations.map((organization) => (
                <option key={organization.organization_id} value={organization.organization_id}>{organization.organizations.name}</option>
              ))}
            </select>
          </label>
        )}
      </header>

      {message && (
        <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950">
          <p role="status">{message}</p>
          {message.includes("Συνδέσου") && <Link href="/login" className="mt-2 inline-block underline">Σύνδεση</Link>}
          {message.includes("ξενοδοχείο") && <Link href="/onboarding" className="mt-2 inline-block underline">Δημιουργία ξενοδοχείου</Link>}
        </div>
      )}

      <section aria-label="Σύνοψη αιτημάτων" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {[
          { label: "Ανοιχτά αιτήματα", count: summary?.open_count },
          { label: "Καθυστερημένα", count: summary?.overdue_count },
          { label: "Σε αναμονή", count: summary?.waiting_count },
        ].map((item) => (
          <article key={item.label} className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="font-medium text-slate-700">{item.label}</h2>
            <p className="mt-4 text-3xl font-semibold text-teal-900">{loading ? "…" : item.count ?? "—"}</p>
            <p className="mt-2 text-sm text-slate-500">Από τα αιτήματα του ενεργού ξενοδοχείου.</p>
          </article>
        ))}
      </section>

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 p-6">
          <div>
            <h2 className="text-lg font-semibold">Πρόσφατα αιτήματα</h2>
            <p className="mt-1 text-sm text-slate-600">Τα τελευταία αιτήματα που ενημερώθηκαν.</p>
          </div>
          <Link href="/tickets" className="text-sm font-medium text-teal-800 hover:underline">Όλα τα αιτήματα</Link>
        </div>
        {loading ? (
          <p role="status" className="px-6 py-10 text-center text-slate-500">Φόρτωση…</p>
        ) : summary?.recent_tickets.length ? (
          <ul className="divide-y divide-slate-200">
            {summary.recent_tickets.map((ticket) => (
              <li key={ticket.id} className="flex items-center justify-between gap-4 px-6 py-4">
                <div className="min-w-0">
                  <Link href={`/tickets/${ticket.id}?organization_id=${organizationId}`} className="font-medium hover:text-teal-800 hover:underline">{ticket.title}</Link>
                  <p className="mt-1 text-xs text-slate-500">{ticket.category ? `${ticketCategoryLabels[ticket.category] ?? ticket.category} · ` : ""}{new Date(ticket.created_at).toLocaleString("el-GR")}</p>
                </div>
                <span className="shrink-0 rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">{statusLabels[ticket.status] ?? ticket.status}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-6 py-10 text-center text-sm text-slate-600">Δεν υπάρχουν ακόμη αιτήματα.</p>
        )}
      </section>
    </div>
  );
}
