'use client';

import { useToast } from '@/components/admin/ToastContext';

export default function CopyButton({ text, label = 'Copy prompt', primary = false }) {
  const { toast } = useToast();
  const copy = () => navigator.clipboard.writeText(text).then(() => toast.success('Copied'), () => toast.error('Select the text and copy it'));
  return <button type="button" className={`btn btn-sm ${primary ? 'btn-primary' : 'btn-secondary'}`} onClick={copy}>{label}</button>;
}
