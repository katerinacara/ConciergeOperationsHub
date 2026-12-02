"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { supabase } from "@/utils/supabase/client";

export default function SessionControls() {
  const [email, setEmail] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) return;
    let active = true;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (active) setEmail(session?.user.email ?? "");
    });
    void supabase.auth.getSession().then(({ data: { session } }) => {
      if (active) setEmail(session?.user.email ?? "");
    });
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function signOut() {
    if (!supabase) return;
    setPending(true);
    setMessage("");
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Δεν ήταν δυνατή η αποσύνδεση.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="mt-6 border-t border-slate-200 pt-4">
      {email ? (
        <div className="space-y-2">
          <p className="truncate text-xs text-slate-500" title={email}>{email}</p>
          <button type="button" onClick={() => void signOut()} disabled={pending} className="text-sm font-medium text-teal-800 underline disabled:opacity-50">
            {pending ? "Αποσύνδεση…" : "Αποσύνδεση"}
          </button>
        </div>
      ) : (
        <Link href="/login" className="block text-sm font-medium text-teal-800 hover:underline">Σύνδεση</Link>
      )}
      {message && <p role="status" className="mt-2 text-xs text-red-700">{message}</p>}
    </div>
  );
}
