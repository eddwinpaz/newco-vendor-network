import { useState } from 'react';
import { Anchor, ArrowRight, Lock, ShieldCheck, UserCheck } from 'lucide-react';
import type { DemoAccountOption, MetaResponse } from '../../api/client.js';
import { ExecutionModePill } from '../../components/ProvenanceBadge.js';

export function LoginView({
  meta,
  demoAccounts,
  bootError,
  onLogin,
}: {
  meta: MetaResponse | null;
  demoAccounts: DemoAccountOption[];
  bootError?: string | null;
  onLogin: (email: string, password: string) => Promise<void>;
}) {
  const [email, setEmail] = useState(demoAccounts[2]?.email ?? 'reviewer@newco.example');
  const [password, setPassword] = useState(demoAccounts[2]?.password ?? 'staff-demo');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submitCredentials(nextEmail: string, nextPassword: string) {
    setError(null);
    setSubmitting(true);
    try {
      await onLogin(nextEmail, nextPassword);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleFormSubmit(e: React.FormEvent) {
    e.preventDefault();
    await submitCredentials(email, password);
  }

  return (
    <div className="linen-surface flex min-h-screen flex-col justify-center px-4 py-10 sm:px-6 lg:px-8">
      <div className="mx-auto grid w-full max-w-5xl grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
        {/* Left Editorial Brand Story */}
        <section className="space-y-6 lg:col-span-6">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#cfc6b5] bg-white/80 px-3 py-1 text-xs font-semibold text-[#12263a]">
            <Anchor className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
            <span>Harbor Island Home Management · Vendor Network</span>
          </div>

          <div className="space-y-3">
            <h1 className="font-editorial text-4xl leading-[1.12] font-medium tracking-tight text-[#12263a] sm:text-5xl">
              Turn messy vendor packets into verified, auditable records.
            </h1>
            <p className="max-w-lg text-sm leading-relaxed text-[#4a5d6e]">
              NewCo Vendor Network pairs narrow AI drafting with explicit human-in-the-loop
              verification. Every field links back to verbatim packet evidence, pricing bases
              never collapse into misleading averages, and only authenticated staff can verify
              credentials or approve vendors.
            </p>
          </div>

          {meta && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e4ddd0] bg-white px-3 py-1 font-mono-code text-[11px] font-medium text-[#12263a]">
                Policy Clock: {meta.asOfDate}
              </span>
              <ExecutionModePill mode={meta.ai.executionMode} />
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[#e4ddd0] bg-white px-3 py-1 text-[11px] font-medium text-[#506274]">
                Categories: {meta.policy.service_categories.join(' · ')}
              </span>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 pt-2 sm:grid-cols-2">
            <div className="rounded-xl border border-[#e4ddd0] bg-white/80 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#12263a]">
                <ShieldCheck className="h-4 w-4 text-[#0e6659]" aria-hidden="true" />
                Enforced API Isolation
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#506274]">
                Signed HttpOnly sessions enforce own-vendor boundaries and staff-only approval
                in the Node.js API.
              </p>
            </div>
            <div className="rounded-xl border border-[#e4ddd0] bg-white/80 p-3.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#12263a]">
                <UserCheck className="h-4 w-4 text-[#8f4707]" aria-hidden="true" />
                Drafts Only, Human Approval
              </div>
              <p className="mt-1 text-xs leading-relaxed text-[#506274]">
                Packet text is treated as untrusted input. Receipt of an insurance or license
                ID never equals verification.
              </p>
            </div>
          </div>
        </section>

        {/* Right Demo Session Card */}
        <section
          aria-label="Demo Sign In"
          className="rounded-2xl border border-[#e4ddd0] bg-white p-6 sm:p-8 lg:col-span-6"
          style={{ boxShadow: 'var(--shadow-elevated)' }}
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#0e6659]" aria-hidden="true" />
            <h2 className="font-editorial text-2xl font-medium text-[#12263a]">
              Demo Session Sign-In
            </h2>
          </div>
          <p className="mt-1 text-xs text-[#506274]">
            Choose a seeded demo account below for 1-click sign-in, or enter credentials manually.
            All accounts use synthetic assessment data.
          </p>

          {bootError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3.5 py-2.5 text-xs text-[#b42318]"
            >
              <strong>API Connection Issue:</strong> {bootError}
            </div>
          )}

          {/* One-click seeded demo session buttons */}
          <div className="mt-4 space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-[#6f7f8f]">
              Seeded Demo Accounts
            </div>
            <div className="grid grid-cols-1 gap-2">
              {demoAccounts.map((acct) => {
                const isStaff = acct.role === 'staff';
                return (
                  <button
                    key={acct.id}
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      setEmail(acct.email);
                      setPassword(acct.password);
                      void submitCredentials(acct.email, acct.password);
                    }}
                    className="btn-tactile card-hover flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left"
                    style={{
                      backgroundColor: isStaff ? '#f4fbf9' : '#faf8f4',
                      borderColor: isStaff
                        ? 'var(--accent-teal-border)'
                        : 'var(--border-hairline)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-[#12263a]">
                          {acct.label}
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase"
                          style={{
                            backgroundColor: isStaff
                              ? 'var(--accent-teal-soft)'
                              : '#efebe2',
                            color: isStaff ? 'var(--accent-teal)' : '#4a5d6e',
                          }}
                        >
                          {acct.role}
                        </span>
                      </div>
                      <div className="mt-0.5 font-mono-code text-[11px] text-[#506274]">
                        {acct.email} · <span className="opacity-80">{acct.password}</span>
                      </div>
                    </div>
                    <ArrowRight
                      className="h-4 w-4 shrink-0 text-[#0e6659]"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </div>

          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#e4ddd0]" />
            <span className="text-[11px] font-medium text-[#6f7f8f]">
              or sign in manually
            </span>
            <div className="h-px flex-1 bg-[#e4ddd0]" />
          </div>

          <form onSubmit={handleFormSubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="login-email"
                className="block text-xs font-semibold text-[#12263a]"
              >
                Email
              </label>
              <input
                id="login-email"
                type="email"
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a]"
                required
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="block text-xs font-semibold text-[#12263a]"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 w-full rounded-lg border border-[#cfc6b5] bg-white px-3 py-2 text-sm text-[#12263a]"
                required
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-[#fecdca] bg-[#fef3f2] px-3 py-2 text-xs text-[#b42318]"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="btn-tactile w-full rounded-lg bg-[#12263a] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1c3954] disabled:opacity-50"
            >
              {submitting ? 'Signing in...' : 'Sign In'}
            </button>
          </form>
        </section>
      </div>
    </div>
  );
}
