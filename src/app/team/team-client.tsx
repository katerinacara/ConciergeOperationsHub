"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

type Organization = { organization_id: string; organizations: { name: string } };
type Member = { membership_id?: string; user_id: string; role: string; email?: string | null; display_name?: string | null };
type Department = { id: string; name: string };
type Invitation = { id: string; email: string; role: string; expires_at: string; created_at: string };

const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? "http://127.0.0.1:8000";

async function parseResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    const result = await response.json().catch(() => null);
    throw new Error(result?.detail ?? "Η ενέργεια δεν ολοκληρώθηκε.");
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}

export default function TeamClient() {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [organizationId, setOrganizationId] = useState("");
  const [role, setRole] = useState("");
  const [members, setMembers] = useState<Member[]>([]);
  const [roleDrafts, setRoleDrafts] = useState<Record<string, string>>({});
  const [departments, setDepartments] = useState<Department[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [newDepartment, setNewDepartment] = useState("");
  const [editingDepartmentId, setEditingDepartmentId] = useState("");
  const [departmentDraft, setDepartmentDraft] = useState("");
  const [email, setEmail] = useState("");
  const [inviteRole, setInviteRole] = useState("STAFF");
  const [expiresInDays, setExpiresInDays] = useState("7");
  const [createdToken, setCreatedToken] = useState("");
  const [loading, setLoading] = useState(true);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function loadOrganizations() {
      if (!supabase) { setMessage("Λείπουν οι ρυθμίσεις Supabase από το .env.local."); setLoading(false); return; }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) throw new Error("Συνδέσου για να δεις την ομάδα.");
        const response = await fetch(`${apiUrl}/organizations`, { headers: { Authorization: `Bearer ${session.access_token}` } });
        const data = await parseResponse<Organization[]>(response);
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
    async function loadTeam() {
      setLoading(true);
      setMessage("");
      setRole("");
      setMembers([]);
      setRoleDrafts({});
      setDepartments([]);
      setInvitations([]);
      try {
        const { data: { session } } = await supabase!.auth.getSession();
        if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
        const headers = { Authorization: `Bearer ${session.access_token}` };
        const [context, memberRows, departmentRows] = await Promise.all([
          fetch(`${apiUrl}/organizations/${organizationId}/me`, { headers }).then(parseResponse<{ role: string }>),
          fetch(`${apiUrl}/organizations/${organizationId}/members`, { headers }).then(parseResponse<Member[]>),
          fetch(`${apiUrl}/organizations/${organizationId}/departments`, { headers }).then(parseResponse<Department[]>),
        ]);
        let invitationRows: Invitation[] = [];
        if (["OWNER", "MANAGER"].includes(context.role)) {
          invitationRows = await fetch(`${apiUrl}/organizations/${organizationId}/invitations`, { headers }).then(parseResponse<Invitation[]>);
        }
        if (active) {
          setRole(context.role);
          setMembers(memberRows);
          setDepartments(departmentRows);
          setInvitations(invitationRows);
        }
      } catch (error) {
        if (active) setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η φόρτωση της ομάδας.");
      } finally { if (active) setLoading(false); }
    }
    void loadTeam();
    return () => { active = false; };
  }, [organizationId]);

  async function createDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newDepartment.trim() || !organizationId || !supabase) return;
    setPending(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/departments`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: newDepartment }),
      });
      const department = await parseResponse<Department>(response);
      setDepartments((current) => [...current, department].sort((a, b) => a.name.localeCompare(b.name, "el")));
      setNewDepartment("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η δημιουργία τμήματος."); }
    finally { setPending(false); }
  }

  async function renameDepartment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!departmentDraft.trim() || !organizationId || !supabase) return;
    setPending(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/departments/${editingDepartmentId}`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ name: departmentDraft }),
      });
      const updated = await parseResponse<Department>(response);
      setDepartments((current) => current.map((department) => department.id === updated.id ? updated : department).sort((a, b) => a.name.localeCompare(b.name, "el")));
      setEditingDepartmentId("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η μετονομασία."); }
    finally { setPending(false); }
  }

  async function createInvitation(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!organizationId || !supabase) return;
    setPending(true); setMessage(""); setCreatedToken("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/invitations`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ email, role: inviteRole, expires_in_days: Number(expiresInDays) }),
      });
      const result = await parseResponse<{ invitation: Invitation; token: string }>(response);
      setInvitations((current) => [result.invitation, ...current]);
      setCreatedToken(result.token);
      setEmail("");
      setMessage("Η πρόσκληση δημιουργήθηκε. Αντέγραψε τον κωδικό και στείλ’ τον στο μέλος.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η δημιουργία πρόσκλησης."); }
    finally { setPending(false); }
  }

  async function revokeInvitation(invitationId: string) {
    if (!organizationId || !supabase) return;
    setPending(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/invitations/${invitationId}`, {
        method: "DELETE", headers: { Authorization: `Bearer ${session.access_token}` },
      });
      await parseResponse<void>(response);
      setInvitations((current) => current.filter((invitation) => invitation.id !== invitationId));
    } catch (error) { setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η ανάκληση."); }
    finally { setPending(false); }
  }

  async function deactivateMember(member: Member) {
    if (role !== "OWNER" || !member.membership_id || !organizationId || !supabase) return;
    const label = member.display_name || member.email || "αυτό το μέλος";
    if (!window.confirm(`Να απενεργοποιηθεί η πρόσβαση του ${label};`)) return;
    setPending(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/members/${member.membership_id}/deactivate`, {
        method: "POST",
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      await parseResponse<Member>(response);
      setMembers((current) => current.filter((item) => item.membership_id !== member.membership_id));
      setMessage("Η πρόσβαση του μέλους απενεργοποιήθηκε.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η απενεργοποίηση του μέλους.");
    } finally { setPending(false); }
  }

  async function updateMemberRole(member: Member) {
    const membershipId = member.membership_id;
    const nextRole = membershipId ? roleDrafts[membershipId] : undefined;
    if (role !== "OWNER" || !membershipId || !nextRole || nextRole === member.role || !organizationId || !supabase) return;
    setPending(true); setMessage("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error("Η σύνδεση έληξε. Συνδέσου ξανά.");
      const response = await fetch(`${apiUrl}/organizations/${organizationId}/members/${membershipId}/role`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ role: nextRole }),
      });
      const updated = await parseResponse<{ membership_id: string; role: string }>(response);
      setMembers((current) => current.map((item) => item.membership_id === updated.membership_id ? { ...item, role: updated.role } : item));
      setRoleDrafts((current) => { const drafts = { ...current }; delete drafts[membershipId]; return drafts; });
      setMessage("Ο ρόλος του μέλους ενημερώθηκε.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η αλλαγή ρόλου.");
    } finally { setPending(false); }
  }

  async function copyInvitationToken() {
    try {
      await navigator.clipboard.writeText(createdToken);
      setMessage("Ο κωδικός αντιγράφηκε.");
    } catch { setMessage("Δεν ήταν δυνατή η αντιγραφή. Επίλεξε και αντέγραψε τον κωδικό χειροκίνητα."); }
  }

  const isManager = ["OWNER", "MANAGER"].includes(role);
  const canInviteManager = role === "OWNER";

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div><p className="text-sm font-medium text-teal-700">ΔΙΑΧΕΙΡΙΣΗ ΟΜΑΔΑΣ</p><h1 className="mt-2 text-3xl font-semibold">Ομάδα</h1><p className="mt-2 text-slate-600">Μέλη, προσκλήσεις και τμήματα του ξενοδοχείου.</p></div>
        {organizations.length > 1 && <label className="text-sm font-medium">Ξενοδοχείο
          <select value={organizationId} onChange={(event) => setOrganizationId(event.target.value)} className="mt-1 block rounded-lg border border-slate-300 bg-white px-3 py-2">
            {organizations.map((org) => <option key={org.organization_id} value={org.organization_id}>{org.organizations.name}</option>)}
          </select>
        </label>}
      </header>

      {message && <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-950"><p role="status">{message}</p>{message.includes("Συνδέσου") && <Link href="/login" className="mt-2 inline-block underline">Σύνδεση</Link>}</div>}

      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 p-6"><h2 className="text-lg font-semibold">Ενεργά μέλη</h2>{role === "OWNER" && <p className="mt-1 text-sm text-slate-600">Οι Owners μπορούν να αλλάζουν ρόλους και να απενεργοποιούν μέλη.</p>}</div>
        {loading ? <p role="status" className="px-6 py-8 text-center text-slate-500">Φόρτωση…</p> : members.length ? (
          <ul className="divide-y divide-slate-200">{members.map((member) => {
            const membershipId = member.membership_id;
            const roleDraft = membershipId ? roleDrafts[membershipId] ?? member.role : member.role;
            return <li key={member.user_id} className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
              <div><p className="font-medium text-slate-800">{member.display_name || member.email || `Μέλος ${member.user_id.slice(0, 8)}`}</p>{member.display_name && member.email && <p className="mt-1 text-sm text-slate-500">{member.email}</p>}</div>
              <div className="flex flex-wrap items-center gap-3">
                {role === "OWNER" && membershipId ? <>
                  <select aria-label={`Ρόλος ${member.email || member.user_id.slice(0, 8)}`} value={roleDraft} onChange={(event) => setRoleDrafts((current) => ({ ...current, [membershipId]: event.target.value }))} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm">
                    <option value="OWNER">Owner</option><option value="MANAGER">Manager</option><option value="STAFF">Staff</option>
                  </select>
                  {roleDraft !== member.role && <button type="button" disabled={pending} onClick={() => void updateMemberRole(member)} className="text-sm font-medium text-teal-800 underline disabled:opacity-50">Αποθήκευση ρόλου</button>}
                  <button type="button" disabled={pending} onClick={() => void deactivateMember(member)} className="text-sm text-red-700 underline disabled:opacity-50">Απενεργοποίηση</button>
                </> : <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-medium text-teal-900">{member.role}</span>}
              </div>
            </li>;
          })}</ul>
        ) : <p className="px-6 py-8 text-center text-sm text-slate-600">Δεν υπάρχουν μέλη.</p>}
      </section>

      <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        <div><h2 className="text-lg font-semibold">Τμήματα</h2><p className="mt-1 text-sm text-slate-600">Τα τμήματα μπορούν να χρησιμοποιηθούν στην ανάθεση αιτημάτων.</p></div>
        {departments.length ? <ul className="divide-y divide-slate-200">{departments.map((department) => <li key={department.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          {editingDepartmentId === department.id ? <form onSubmit={renameDepartment} className="flex flex-1 gap-2">
            <input value={departmentDraft} onChange={(event) => setDepartmentDraft(event.target.value)} maxLength={80} required className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
            <button type="submit" disabled={pending} className="rounded-lg bg-teal-800 px-3 py-2 text-sm font-medium text-white disabled:opacity-50">Αποθήκευση</button>
            <button type="button" onClick={() => setEditingDepartmentId("")} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Άκυρο</button>
          </form> : <><span className="font-medium">{department.name}</span>{isManager && <button type="button" onClick={() => { setEditingDepartmentId(department.id); setDepartmentDraft(department.name); }} className="text-sm text-teal-800 underline">Μετονομασία</button>}</>}
        </li>)}</ul> : <p className="text-sm text-slate-500">Δεν έχουν δημιουργηθεί τμήματα.</p>}
        {isManager && <form onSubmit={createDepartment} className="flex flex-col gap-3 border-t border-slate-200 pt-4 sm:flex-row">
          <input value={newDepartment} onChange={(event) => setNewDepartment(event.target.value)} placeholder="Όνομα νέου τμήματος" maxLength={80} required className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2" />
          <button type="submit" disabled={pending} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">Προσθήκη τμήματος</button>
        </form>}
      </section>

      {isManager && <section className="space-y-5 rounded-xl border border-slate-200 bg-white p-6">
        <div><h2 className="text-lg font-semibold">Προσκλήσεις</h2><p className="mt-1 text-sm text-slate-600">Ο κωδικός εμφανίζεται μία φορά. Μοιράσου τον με το μέλος και ζήτησέ του να τον εξαργυρώσει μετά τη σύνδεση.</p></div>
        <form onSubmit={createInvitation} className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-medium">Email<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <label className="text-sm font-medium">Ρόλος<select value={inviteRole} onChange={(event) => setInviteRole(event.target.value)} className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2">
            <option value="STAFF">Staff</option>{canInviteManager && <option value="MANAGER">Manager</option>}
          </select></label>
          <label className="text-sm font-medium">Ισχύς (ημέρες)<input type="number" min={1} max={30} value={expiresInDays} onChange={(event) => setExpiresInDays(event.target.value)} required className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2" /></label>
          <div className="flex items-end"><button type="submit" disabled={pending} className="rounded-lg bg-teal-800 px-4 py-2 font-medium text-white disabled:opacity-50">Δημιουργία πρόσκλησης</button></div>
        </form>
        {createdToken && <div className="space-y-3 rounded-lg border border-teal-200 bg-teal-50 p-4">
          <p className="text-sm font-medium text-teal-950">Αντέγραψε τον κωδικό τώρα. Δεν αποθηκεύεται ούτε εμφανίζεται ξανά.</p>
          <textarea readOnly value={createdToken} rows={2} className="block w-full rounded border border-teal-200 bg-white p-2 font-mono text-sm" />
          <button type="button" onClick={copyInvitationToken} className="rounded-lg border border-teal-800 px-3 py-2 text-sm font-medium text-teal-900">Αντιγραφή κωδικού</button>
        </div>}
        <div>
          <h3 className="font-medium">Ενεργές προσκλήσεις</h3>
          {invitations.length ? <ul className="mt-2 divide-y divide-slate-200">{invitations.map((invitation) => <li key={invitation.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-medium">{invitation.email} <span className="text-xs text-slate-500">· {invitation.role}</span></p><p className="mt-1 text-xs text-slate-500">Λήγει {new Date(invitation.expires_at).toLocaleString("el-GR")}</p></div>
            <button type="button" disabled={pending} onClick={() => void revokeInvitation(invitation.id)} className="text-sm text-red-700 underline disabled:opacity-50">Ανάκληση</button>
          </li>)}</ul> : <p className="mt-2 text-sm text-slate-500">Δεν υπάρχουν ενεργές προσκλήσεις.</p>}
        </div>
      </section>}
    </div>
  );
}
