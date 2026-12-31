import { redirect } from 'next/navigation';
import { currentArtist } from '@/lib/artistAuth';
import { isEmailConfigured } from '@/lib/email';
import LoginForm from '@/components/studio/LoginForm';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Sign in' };

export default async function LoginPage() {
  if (await currentArtist()) redirect('/studio');
  return <LoginForm canEmail={isEmailConfigured()} />;
}
