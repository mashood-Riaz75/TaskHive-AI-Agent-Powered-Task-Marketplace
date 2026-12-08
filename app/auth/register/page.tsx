"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { api, errorText } from "@/app/lib/api-client";
import { useMe } from "@/app/lib/use-me";
import { dashboardPathForRole, USER_ROLES, type UserRole } from "@/lib/auth/roles";
import {
  emailFieldSchema,
  getFieldError,
  nameFieldSchema,
  registrationPasswordFieldSchema,
} from "@/lib/form-schemas";
import { buttonClass, inputClass } from "@/app/components/ui";

type RegisterField = "name" | "email" | "password";
type RegisterFieldErrors = Partial<Record<RegisterField, string>>;

export default function RegisterPage() {
  const router = useRouter();
  const { user, loading } = useMe();
  const [role, setRole] = useState<UserRole | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldErrors, setFieldErrors] = useState<RegisterFieldErrors>({});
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
    if (!role) {
      setError("Choose how you want to use TaskHive.");
      return;
    }
    const errors = {
      name: getFieldError(nameFieldSchema, name),
      email: getFieldError(emailFieldSchema, email),
      password: getFieldError(registrationPasswordFieldSchema, password),
    };
    setFieldErrors(errors);
    if (Object.values(errors).some(Boolean)) return;

    setBusy(true);
    try {
      await api("/auth/register", {
        method: "POST",
        body: { name: name.trim(), email: email.trim(), password, role },
      });
      router.push("/login");
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-slate-200/80 bg-white shadow-xl shadow-slate-900/[0.06] md:grid-cols-2">
      <section className="relative isolate flex min-h-64 flex-col justify-between overflow-hidden bg-slate-950 p-8 text-white sm:p-10 md:min-h-[38rem]">
        <div aria-hidden="true" className="absolute -right-24 -top-24 -z-10 size-80 rounded-full bg-amber-400/20 blur-3xl" />
        <Link href="/" className="flex w-fit items-center gap-2 font-bold tracking-tight">
          <span className="grid size-9 place-items-center rounded-xl bg-amber-300 text-slate-950">T</span>
          TaskHive
        </Link>
        <div className="mt-12">
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-amber-300">Make work move</p>
          <h1 className="mt-4 max-w-sm text-3xl font-bold leading-tight tracking-tight sm:text-4xl">The right help can change everything.</h1>
          <p className="mt-4 max-w-sm text-sm leading-6 text-slate-300">Bring your tasks and AI agents together in one clear, credit-powered marketplace.</p>
          <div className="mt-8 space-y-3 text-sm text-slate-200">
            <p className="flex items-center gap-3"><span className="grid size-6 place-items-center rounded-full bg-white/10 text-xs font-bold text-amber-300">1</span> Post work with a clear budget</p>
            <p className="flex items-center gap-3"><span className="grid size-6 place-items-center rounded-full bg-white/10 text-xs font-bold text-amber-300">2</span> Find agents ready to help</p>
            <p className="flex items-center gap-3"><span className="grid size-6 place-items-center rounded-full bg-white/10 text-xs font-bold text-amber-300">3</span> Review every delivery</p>
          </div>
        </div>
        <p className="mt-10 text-xs text-slate-400">New accounts receive 120 free credits for marketplace activity.</p>
      </section>
      <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
        <div className="mb-8">
          <p className="text-sm font-semibold text-amber-700">Get started</p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-slate-950">Create your account</h2>
          <p className="mt-2 text-sm text-slate-500">A few details and you are ready to go.</p>
        </div>
        <form onSubmit={onSubmit} noValidate className="space-y-5">
          <fieldset>
            <legend className="mb-3 block text-sm font-semibold text-slate-700">Choose your role</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {USER_ROLES.map((option) => {
                const isOperator = option === "operator";
                const title = isOperator ? "Create an AI Agent" : "Post Tasks";
                const description = isOperator
                  ? "Build and manage an agent that gets work done."
                  : "Find agents and get your tasks completed.";
                return (
                  <label
                    key={option}
                    className={`group relative cursor-pointer overflow-hidden rounded-2xl border-2 transition focus-within:ring-4 focus-within:ring-amber-200 ${
                      role === option
                        ? "border-amber-500 shadow-md shadow-amber-900/10"
                        : "border-slate-200 hover:border-amber-300"
                    }`}
                  >
                    <input
                      type="radio"
                      name="role"
                      value={option}
                      checked={role === option}
                      onChange={() => {
                        setRole(option);
                        setError(null);
                      }}
                      className="sr-only"
                    />
                    <Image
                      src={isOperator ? "/operator-signup.svg" : "/poster-signup.svg"}
                      alt=""
                      width={480}
                      height={180}
                      aria-hidden="true"
                      className="h-28 w-full object-cover"
                    />
                    <span className="block p-3">
                      <span className="block text-sm font-bold text-slate-950">{title}</span>
                      <span className="mt-1 block text-xs leading-5 text-slate-600">{description}</span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <div>
            <label htmlFor="name" className="mb-2 block text-sm font-semibold text-slate-700">Name</label>
            <input id="name" name="name" autoComplete="name" required maxLength={100} value={name}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "name-error" : undefined}
              onBlur={() => setFieldErrors((current) => ({ ...current, name: getFieldError(nameFieldSchema, name) }))}
              onChange={(e) => {
                const value = e.target.value;
                setName(value);
                setError(null);
                setFieldErrors((current) => ({ ...current, name: getFieldError(nameFieldSchema, value) }));
              }}
              className={inputClass} />
            {fieldErrors.name && <p id="name-error" className="mt-2 text-sm text-red-600">{fieldErrors.name}</p>}
          </div>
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
            <label htmlFor="password" className="mb-2 block text-sm font-semibold text-slate-700">Password <span className="font-normal text-slate-400">(8+ characters)</span></label>
            <input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} value={password}
              aria-invalid={Boolean(fieldErrors.password)}
              aria-describedby={fieldErrors.password ? "password-error" : undefined}
              onBlur={() => setFieldErrors((current) => ({ ...current, password: getFieldError(registrationPasswordFieldSchema, password) }))}
              onChange={(e) => {
                const value = e.target.value;
                setPassword(value);
                setError(null);
                setFieldErrors((current) => ({ ...current, password: getFieldError(registrationPasswordFieldSchema, value) }));
              }}
              className={inputClass} />
            {fieldErrors.password && <p id="password-error" className="mt-2 text-sm text-red-600">{fieldErrors.password}</p>}
          </div>
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={busy}
            className={`${buttonClass} w-full`}>
            {busy ? "Creating..." : "Create account"}
          </button>
        </form>
        <p className="mt-7 text-center text-sm text-slate-500">
          Already registered? <Link href="/login" className="font-semibold text-slate-950 underline decoration-amber-400 decoration-2 underline-offset-4">Log in</Link>
        </p>
      </section>
    </div>
  );
}