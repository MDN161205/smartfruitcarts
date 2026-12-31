'use client';

import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect, useState} from 'react';
import {LogOut, ShieldAlert} from 'lucide-react';
import type {AuthUser, UserRole} from '@/lib/types';

export const AUTH_SESSION_KEY = 'smartcart_auth_session';

interface StoredSession {
  token: string | null;
  user: AuthUser;
}

export function readAuthSession(): StoredSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(AUTH_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (!parsed?.user || (parsed.user.role !== 'BUYER' && parsed.user.role !== 'VENDOR')) {
      return null;
    }
    return {
      token: parsed.token ?? null,
      user: parsed.user,
    };
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.removeItem(AUTH_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Strictly separates Buyer and Vendor accounts.
 * - Unauthenticated users are sent back to `/` to sign in.
 * - A Buyer cannot open Vendor screens (and never sees vendor controls/cost prices).
 * - A Vendor cannot open Buyer screens inside their vendor account.
 */
export function RoleGuard({
  requiredRole,
  children,
}: {
  requiredRole: UserRole;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [status, setStatus] = useState<'checking' | 'allowed' | 'mismatch'>('checking');
  const [currentRole, setCurrentRole] = useState<UserRole | null>(null);

  useEffect(() => {
    const session = readAuthSession();
    if (!session) {
      router.replace('/');
      return;
    }
    setCurrentRole(session.user.role);
    if (session.user.role !== requiredRole) {
      setStatus('mismatch');
      return;
    }
    setStatus('allowed');
  }, [requiredRole, router]);

  if (status === 'checking') {
    return (
      <main className="min-h-screen bg-surface-ground flex items-center justify-center p-6">
        <p className="text-sm font-semibold text-on-surface-muted">Checking account access…</p>
      </main>
    );
  }

  if (status === 'mismatch') {
    const homeHref = currentRole === 'VENDOR' ? '/vendor' : '/buyer';
    const currentLabel = currentRole === 'VENDOR' ? 'Vendor' : 'Buyer';
    const requiredLabel = requiredRole === 'VENDOR' ? 'Vendor' : 'Buyer';

    return (
      <main className="min-h-screen bg-surface-ground flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-surface-card border border-outline-subtle rounded-3xl p-6 shadow-sm text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-mango-amber-container text-on-mango-amber-container flex items-center justify-center">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-headline text-xl font-extrabold text-on-surface">
              {requiredLabel} Account Required
            </h1>
            <p className="text-sm text-on-surface-muted leading-relaxed">
              You are signed in with a <strong>{currentLabel}</strong> account. Buyer and Vendor
              sections are kept completely separate.
            </p>
          </div>
          <div className="space-y-2.5 pt-1">
            <Link
              href={homeHref}
              className="w-full min-h-12 rounded-xl bg-primary text-white text-sm font-extrabold inline-flex items-center justify-center hover:bg-fresh-leaf-green"
            >
              Go to {currentLabel} Section
            </Link>
            <button
              type="button"
              onClick={() => {
                clearAuthSession();
                router.replace('/');
              }}
              className="w-full min-h-11 rounded-xl bg-surface-subtle text-on-surface text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-outline-subtle cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Sign Out &amp; Switch Account</span>
            </button>
          </div>
        </div>
      </main>
    );
  }

  return <>{children}</>;
}
