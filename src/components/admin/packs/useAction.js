'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useToast } from '@/components/admin/ToastContext';

export async function postAction(url, action, body) {
  const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, action }) });
  const json = await res.json().catch(() => null);
  if (!json?.success) throw new Error(json?.error || 'Something went wrong. Try again');
  return json.data;
}

/** Run a named action, show the outcome and reload the page data. Resolves to null when it failed. */
export function useAction(url = '/api/admin/packs/actions') {
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const { toast } = useToast();
  async function run(action, body = {}, done = '') {
    setBusy(true);
    try {
      const data = await postAction(url, action, body);
      if (done) toast.success(done);
      router.refresh();
      return data;
    } catch (error) {
      toast.error(error.message);
      return null;
    } finally {
      setBusy(false);
    }
  }
  return [run, busy];
}
