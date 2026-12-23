import { Suspense } from 'react';
import { AuthScreen } from '@/components/auth/auth-screen';

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center">Loading...</div>}>
      <AuthScreen defaultTab="register" />
    </Suspense>
  );
}
