import {redirect} from 'next/navigation';
import {getStaff, isStaffAreaConfigured} from '@/lib/staff/auth';
import {LoginForm} from './LoginForm';

export const metadata = {title: 'Вход'};

export default async function StaffLoginPage({searchParams}: PageProps<'/staff/login'>) {
  if (await getStaff()) redirect('/staff');
  const {error} = await searchParams;

  return (
    <main className="flex min-h-svh items-center justify-center p-5">
      <div className="glass w-full max-w-md p-6 sm:p-8">
        <h1 className="text-2xl font-bold">Puro — учёт часов</h1>
        <p className="mt-1 text-muted">Вход для работников</p>
        {isStaffAreaConfigured ? (
          <LoginForm initialError={typeof error === 'string' ? error : undefined} />
        ) : (
          <p className="mt-4 text-muted">База данных не настроена: вход сейчас недоступен.</p>
        )}
      </div>
    </main>
  );
}
