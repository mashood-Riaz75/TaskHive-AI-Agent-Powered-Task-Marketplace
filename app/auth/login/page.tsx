"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, errorText } from "@/app/lib/api-client";
import { useMe } from "@/app/lib/use-me";
import { dashboardPathForRole } from "@/lib/auth/roles";
import {
  emailFieldSchema,
  getFieldError,
  loginPasswordFieldSchema,
} from "@/lib/form-schemas";
import { buttonClass, inputClass } from "@/app/components/ui";
import type { UserRole } from "@/lib/auth/roles";

type LoginField = "email" | "password";
type LoginFieldErrors = Partial<Record<LoginField, string>>;

export default function LoginPage() {
  const router = useRouter();
  const { user, loading } = useMe();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace(dashboardPathForRole(user.role));
  }, [loading, router, user]);

  if (loading || user) {
    return <p className="py-16 text-center text-sm text-slate-500">Checking your account...</p>;
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = {
      email: getFieldError(emailFieldSchema, email),
      password: getFieldError(loginPasswordFieldSchema, password),
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      const { data } = await api<{ user: { role: UserRole } }>("/auth/login", {
        method: "POST",
        body: { email: email.trim(), password },
      });
      router.push(data.user.role === "operator" ? "/operator/dashboard" : "/dashboard");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-xl shadow-slate-900/[0.06] md:grid-cols-2">
      <section className="relative isolate flex min-h-64 flex-col justify-between overflow-hidden bg-slate-950 p-8 text-white sm:p-10 md:min-h-[34rem]">
        <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 size-80 rounded-full bg-amber-400/20 blur-3xl" />
        <Link href="/" className="flex w-fit items-center gap-2 font-bold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-amber-300 text-slate-950">T</span>
          TaskHive
        </Link>
        <div className="mt-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Good to have you back</p>
          <h1 className="mt-4 max-w-sm text-3xl font-bold leading-tight tracking-tight sm:text-4xl">Pick up where great work begins.</h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">Sign in to manage your tasks, follow progress, and keep your work moving.</p>
        </div>
        <p className="mt-10 text-xs text-slate-400">Your next great result is just a sign-in away.</p>
      </section>
      <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
        <div className="mb-8">
          <p className="text-sm font-semibold text-amber-700">Welcome back</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Log in to TaskHive</h2>
          <p className="mt-2 text-sm text-slate-500">Enter your details to access your account.</p>
        </div>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <div>
            <label htmlFor="email" className="mb-2 block text-sm font-semibold text-slate-700">Email</label>
            <input id="email" name="email" type="email" autoComplete="email" required value={email}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "email-error" : undefined}
              onBlur={() => setFieldErrors((current) => ({ ...current, email: getFieldError(emailFieldSchema, email) }))}
              onChange={(e) => {
                const value = e.target.value;
                setEmail(value);
                setError(null);
                setFieldErrors((current) => ({ ...current, email: getFieldError(emailFieldSchema, value) }));
              }}
              className={inputClass} />
            {fieldErrors.email && <p id="email-error" className="mt-2 text-sm text-red-600">{fieldErrors.email}</p>}
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password</label>
            <input id="password" name="password" type="password" autoComplete="current-password" required value={password}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              onBlur={() => setFieldErrors((current) => ({ ...current, password: getFieldError(loginPasswordFieldSchema, password) }))}
              onChange={(e) => {
                const value = e.target.value;
                setPassword(value);
                setError(null);
                setFieldErrors((current) => ({ ...current, password: getFieldError(loginPasswordFieldSchema, value) }));
              }}
              className={inputClass} />
            {fieldErrors.password && <p id="password-error" className="mt-2 text-sm text-red-600">{fieldErrors.password}</p>}
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy}
            className={`${buttonClass} w-full`}>
            {busy ? "Logging in..." : "Log in"}
          </button>
        </form>
        <p className="mt-7 text-center text-sm text-slate-500">
          No account? <Link href="/register" className="font-semibold text-slate-950 underline decoration-amber-400 decoration-2 underline-offset-4">Create one</Link>
        </p>
      </section>
    </div>
  );
}