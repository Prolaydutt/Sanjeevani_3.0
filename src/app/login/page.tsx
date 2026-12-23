import { Suspense } from 'react';
import { AuthScreen } from '@/components/auth/auth-screen';

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <AuthScreen defaultTab="login" />
    </Suspense>
  );
}
