'use client';

import {useState} from 'react';
import {useRouter} from 'next/navigation';
import {staffEmail} from '@/lib/staff/login';
import {createBrowserSupabase} from '@/lib/supabase/browser';

const ERRORS: Record<string, string> = {
  no_access: 'Этот аккаунт отключён. Обратитесь к руководителю.'
};

/** Login + password. The account and its password are created by the owner in the admin panel. */
export function LoginForm({initialError}: {initialError?: string}) {
  const router = useRouter();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError ? (ERRORS[initialError] ?? initialError) : '');
  const [busy, setBusy] = useState(false);

  const signIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    const {error: failed} = await createBrowserSupabase().auth.signInWithPassword({email: staffEmail(login), password});
    if (failed) {
      setBusy(false);
      return setError('Неверный логин или пароль.');
    }
    router.replace('/staff');
    router.refresh();
  };

  return (
    <form onSubmit={signIn} className="mt-6 space-y-4">
      <div>
        <label htmlFor="staff-login" className="label">
          Логин
        </label>
        <input
          id="staff-login"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
          className="field"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
        />
      </div>
      <div>
        <label htmlFor="staff-password" className="label">
          Пароль
        </label>
        <input
          id="staff-password"
          type="password"
          autoComplete="current-password"
          required
          className="field"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={busy}
        className="inline-flex min-h-13 w-full items-center justify-center rounded-xl bg-teal-3 px-4 text-lg font-semibold text-white hover:bg-teal-2 disabled:opacity-50"
      >
        {busy ? 'Вхожу…' : 'Войти'}
      </button>
    </form>
  );
}
