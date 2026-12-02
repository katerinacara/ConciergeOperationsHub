"use client";

import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

type TicketComment = {
  id: string;
  author_membership_id: string;
  body: string;
  created_at: string;
};

type TicketActivity = {
  id: string;
  actor_membership_id: string | null;
  event_type: string;
  details: Record<string, unknown>;
  created_at: string;
};

type Member = { membership_id?: string; user_id: string; role: string; email?: string | null; display_name?: string | null };
type Department = { id: string; name: string };
type Assignment = { assigned_user_id: string | null; assigned_department_id: string | null };

type Props = {
  organizationId: string;
  ticketId: string;
  updatedAt: string;
  assignment: Assignment;
  onAssignmentUpdated: (assignment: Assignment) => void;
};

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";
const eventLabels: Record<string, string> = {
  TICKET_CREATED: "Το αίτημα δημιουργήθηκε",
  STATUS_CHANGED: "Άλλαξε η κατάσταση",
  ASSIGNMENT_CHANGED: "Άλλαξε η ανάθεση",
  COMMENT_ADDED: "Προστέθηκε σχόλιο",
};

async function responseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.detail ?? "Η ενέργεια δεν ολοκληρώθηκε.");
  }
  return response.json();
}

function formatDate(value: string) {
  return new Date(value).toLocaleString("el-GR");
}

export default function TicketCollaboration({
  organizationId,
  ticketId,
  updatedAt,
  assignment,
  onAssignmentUpdated,
}: Props) {
  const [comments, setComments] = useState<TicketComment[]>([]);
  const [activity, setActivity] = useState<TicketActivity[]>([]);
  const [members, setMembers] = useState<Member[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [role, setRole] = useState("");
  const [assigneeId, setAssigneeId] = useState(assignment.assigned_user_id ?? "");
  const [departmentId, setDepartmentId] = useState(assignment.assigned_department_id ?? "");
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let active = true;

    async function loadCollaboration() {
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις τη συνεργασία του αιτήματος.");
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const ticketPath = `${apiUrl}/organizations/${organizationId}/tickets/${ticketId}`;
        const [commentResult, activityResult, contextResult, memberResult] = await Promise.allSettled([
          fetch(`${ticketPath}/comments`, { headers }).then(responseJson<TicketComment[]>),
          fetch(`${ticketPath}/activity`, { headers }).then(responseJson<TicketActivity[]>),
          fetch(`${apiUrl}/organizations/${organizationId}/me`, { headers }).then(responseJson<{ role: string }>),
          fetch(`${apiUrl}/organizations/${organizationId}/members`, { headers }).then(responseJson<Member[]>),
        ]);

        if (!active) return;
        if (commentResult.status === "fulfilled") setComments(commentResult.value);
        else setMessage(commentResult.reason instanceof Error ? commentResult.reason.message : "Δεν ήταν δυνατή η φόρτωση των σχολίων.");
        if (activityResult.status === "fulfilled") setActivity(activityResult.value);
        if (memberResult.status === "fulfilled") setMembers(memberResult.value);
        if (contextResult.status === "fulfilled") {
          setRole(contextResult.value.role);
          if (["OWNER", "MANAGER"].includes(contextResult.value.role)) {
            const [departmentResult] = await Promise.allSettled([
              fetch(`${apiUrl}/organizations/${organizationId}/departments`, { headers }).then(responseJson<Department[]>),
            ]);
            if (!active) return;
            if (departmentResult.status === "fulfilled") setDepartments(departmentResult.value);
          }
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση των στοιχείων.");
      }
    }

    void loadCollaboration();
    return () => { active = false; };
  }, [organizationId, ticketId, updatedAt]);

  async function submitComment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comment.trim() || !supabase) return;
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets/${ticketId}/comments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ body: comment }),
      });
      const created = await responseJson<TicketComment>(response);
      setComments((current) => [...current, created]);
      setComment("");
      const activityResponse = await fetch(`${apiUrl}/organizations/${organizationId}/tickets/${ticketId}/activity`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      setActivity(await responseJson<TicketActivity[]>(activityResponse));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η αποθήκευση του σχολίου.");
    } finally {
      setPending(false);
    }
  }

  async function saveAssignment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) return;
    setPending(true);
    setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/tickets/${ticketId}/assignment`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          assigned_user_id: assigneeId || null,
          assigned_department_id: departmentId || null,
        }),
      });
      const updated: Assignment = await responseJson<Assignment>(response);
      onAssignmentUpdated(updated);
      setMessage("Η ανάθεση ενημερώθηκε.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η αλλαγή ανάθεσης.");
    } finally {
      setPending(false);
    }
  }

  const memberNames = new Map(members.map((member) => [
    member.membership_id,
    member.display_name || member.email || member.user_id.slice(0, 8),
  ]).filter((entry): entry is [string, string] => Boolean(entry[0])));

  return (
    <div className="space-y-6">
      {role && ["OWNER", "MANAGER"].includes(role) && (
        <form onSubmit={saveAssignment} className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
          <div>
            <h2 className="text-lg font-semibold">Ανάθεση</h2>
            <p className="mt-1 text-sm text-slate-600">Επίλεξε υπεύθυνο και τμήμα.</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Υπεύθυνος
              <select value={assigneeId} onChange={(event) => setAssigneeId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">Χωρίς υπεύθυνο</option>
                {members.map((member) => <option key={member.user_id} value={member.user_id}>{member.role} · {member.display_name || member.email || member.user_id.slice(0, 8)}</option>)}
              </select>
            </label>
            <label className="text-sm font-medium">
              Τμήμα
              <select value={departmentId} onChange={(event) => setDepartmentId(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
                <option value="">Χωρίς τμήμα</option>
                {departments.map((department) => <option key={department.id} value={department.id}>{department.name}</option>)}
              </select>
            </label>
          </div>
          <button type="submit" disabled={pending || (assigneeId === (assignment.assigned_user_id ?? "") && departmentId === (assignment.assigned_department_id ?? ""))} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">
            Αποθήκευση ανάθεσης
          </button>
        </form>
      )}

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-lg font-semibold">Σχόλια ομάδας</h2>
          <p className="mt-1 text-sm text-slate-600">Εσωτερική επικοινωνία για το συγκεκριμένο αίτημα.</p>
        </div>
        {comments.length === 0 ? (
          <p className="text-sm text-slate-500">Δεν υπάρχουν σχόλια ακόμη.</p>
        ) : (
          <ul className="space-y-3">
            {comments.map((item) => (
              <li key={item.id} className="rounded-lg bg-slate-50 p-4">
                <p className="whitespace-pre-wrap text-sm text-slate-800">{item.body}</p>
                <p className="mt-2 text-xs text-slate-500">{memberNames.get(item.author_membership_id) ?? "Μέλος ομάδας"} · {formatDate(item.created_at)}</p>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={submitComment} className="space-y-3 border-t border-slate-200 pt-4">
          <label htmlFor="ticket-comment" className="font-medium">Προσθήκη σχολίου</label>
          <textarea id="ticket-comment" value={comment} onChange={(event) => setComment(event.target.value)} rows={3} maxLength={10000} required className="block w-full rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" disabled={pending || !comment.trim()} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">Προσθήκη σχολίου</button>
        </form>
      </section>

      <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h2 className="text-lg font-semibold">Ιστορικό ενεργειών</h2>
          <p className="mt-1 text-sm text-slate-600">Οι αλλαγές καταγράφονται αυτόματα.</p>
        </div>
        {activity.length === 0 ? (
          <p className="text-sm text-slate-500">Δεν υπάρχουν καταγεγραμμένες ενέργειες.</p>
        ) : (
          <ol className="space-y-3">
            {activity.map((item) => (
              <li key={item.id} className="border-l-2 border-teal-700 pl-4">
                <p className="text-sm font-medium">{eventLabels[item.event_type] ?? item.event_type}</p>
                {item.event_type === "STATUS_CHANGED" && <p className="mt-1 text-sm text-slate-600">{String(item.details.from)} → {String(item.details.to)}</p>}
                <p className="mt-1 text-xs text-slate-500">{formatDate(item.created_at)}{item.actor_membership_id && memberNames.has(item.actor_membership_id) ? ` · ${memberNames.get(item.actor_membership_id)}` : ""}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      {message && <p role="status" className="rounded-lg bg-amber-50 p-4 text-sm text-amber-950">{message}</p>}
    </div>
  );
}
