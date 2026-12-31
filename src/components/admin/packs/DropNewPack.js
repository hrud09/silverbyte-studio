'use client';

import { useRouter } from 'next/navigation';
import { useAction } from './useAction';

export default function DropNewPack({ packId }) {
  const [run, busy] = useAction();
  const router = useRouter();
  const drop = async () => {
    if (await run('dropNewPack', { packId }, 'Removed')) router.push('/admin/packs');
  };
  return <div><button type="button" className="btn btn-secondary" disabled={busy} onClick={drop}>Remove this pack request</button></div>;
}
