import { redirect } from 'next/navigation';

/**
 * Short, memorable entry point: /quickshare opens the New Share dialog directly.
 * Admin auth is enforced by the proxy on /admin/*, which brings the operator back
 * here (to /admin/store/share/new) after signing in.
 */
export default function QuickShareShortcut() {
  redirect('/admin/store/share/new');
}
