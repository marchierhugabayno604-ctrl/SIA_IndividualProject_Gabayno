import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { FormField } from '@/components/ui/FormField';
import { applyServerErrors } from '@/lib/apply-server-errors';
import { ApiError } from '@/lib/ApiError';
import { useRegister, useSession } from './api';
import { registerSchema, type RegisterValues } from './schema';

export function RegisterPage() {
  const { data: user, isLoading } = useSession();
  const register = useRegister();
  const navigate = useNavigate();

  const {
    register: field,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', password_confirmation: '' },
  });

  if (!isLoading && user) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = handleSubmit(async (values) => {
    try {
      await register.mutateAsync(values);
      navigate('/', { replace: true });
    } catch (error) {
      if (!applyServerErrors(error, setError)) {
        setError('root', {
          message:
            error instanceof ApiError
              ? error.message
              : 'Something went wrong. Please try again.',
        });
      }
    }
  });

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-100 p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-lg text-xl" style={{ backgroundColor: '#f97316' }}>
            🍕
          </div>
          <h1 className="text-lg font-semibold text-slate-900">
            Lot&apos;s Pizza — Inventory System
          </h1>
          <p className="text-sm text-slate-500">Create your account</p>
        </div>

        <form
          onSubmit={onSubmit}
          className="space-y-4 rounded-lg border border-slate-200 bg-white p-6 shadow-sm"
        >
          {errors.root && (
            <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {errors.root.message}
            </div>
          )}

          <FormField label="Name" htmlFor="name" error={errors.name?.message}>
            <Input
              id="name"
              type="text"
              autoComplete="name"
              invalid={!!errors.name}
              {...field('name')}
            />
          </FormField>

          <FormField label="Email" htmlFor="email" error={errors.email?.message}>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              invalid={!!errors.email}
              {...field('email')}
            />
          </FormField>

          <FormField label="Password" htmlFor="password" error={errors.password?.message}>
            <Input
              id="password"
              type="password"
              autoComplete="new-password"
              invalid={!!errors.password}
              {...field('password')}
            />
          </FormField>

          <FormField
            label="Confirm Password"
            htmlFor="password_confirmation"
            error={errors.password_confirmation?.message}
          >
            <Input
              id="password_confirmation"
              type="password"
              autoComplete="new-password"
              invalid={!!errors.password_confirmation}
              {...field('password_confirmation')}
            />
          </FormField>

          <Button type="submit" className="w-full" loading={isSubmitting}>
            Create account
          </Button>

          <p className="text-center text-xs text-slate-500">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-brand-600 hover:underline">
              Sign in
            </Link>
          </p>
        </form>
      </div>
    </div>
  );
}
