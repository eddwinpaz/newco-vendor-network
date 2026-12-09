import type { ReactNode } from 'react';
import type { SessionUser } from '@newco/shared';
import {
  Anchor,
  CheckSquare,
  ClipboardList,
  FilePlus2,
  LogOut,
  UserCircle2,
} from 'lucide-react';
import type { MetaResponse } from '../../api/client.js';
import { ExecutionModePill } from '../../components/ProvenanceBadge.js';

export type ActiveTab = 'queue' | 'intake' | 'approved' | 'detail';

export function AppShell({
  user,
  meta,
  activeTab,
  queueCount,
  approvedCount,
  onNavigate,
  onLogout,
  children,
}: {
  user: SessionUser;
  meta: MetaResponse | null;
  activeTab: ActiveTab;
  queueCount: number;
  approvedCount: number;
  onNavigate: (tab: Exclude<ActiveTab, 'detail'>) => void;
  onLogout: () => Promise<void>;
  children: ReactNode;
}) {
  const isStaff = user.role === 'staff';

  return (
    <div className="min-h-screen bg-[#f6f3ec] text-[#12263a]">
      <header className="sticky top-0 z-30 border-b border-[#e4ddd0] bg-[#fcfbf8]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2.5 px-4 py-2.5 sm:px-6 lg:flex-nowrap">
          {/* Brand */}
          <div className="flex shrink-0 items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#12263a] text-[#f6f3ec]">
              <Anchor className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-editorial text-base font-semibold leading-none text-[#12263a] sm:text-lg">
                  NewCo Vendor Network
                </span>
                <span className="hidden rounded bg-[#efebe2] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold uppercase tracking-wider text-[#4a5d6e] xl:inline">
                  Harbor Island
                </span>
              </div>
              <p className="mt-0.5 hidden text-[11px] text-[#6f7f8f] sm:block">
                {isStaff
                  ? 'Staff Verification Ledger'
                  : 'Vendor Intake Portal'}
              </p>
            </div>
          </div>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary sections"
            className="flex shrink-0 items-center gap-1 rounded-xl border border-[#e4ddd0] bg-[#f6f3ec] p-1"
          >
            <button
              type="button"
              onClick={() => onNavigate('queue')}
              aria-current={activeTab === 'queue' || activeTab === 'detail' ? 'page' : undefined}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                activeTab === 'queue' || activeTab === 'detail'
                  ? 'bg-white text-[#12263a] shadow-xs'
                  : 'text-[#506274] hover:text-[#12263a]'
              }`}
            >
              <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isStaff ? 'Review Queue' : 'My Record'}</span>
              <span className="rounded-full bg-[#efebe2] px-1.5 font-mono-code text-[10px] text-[#12263a]">
                {queueCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onNavigate('intake')}
              aria-current={activeTab === 'intake' ? 'page' : undefined}
              className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                activeTab === 'intake'
                  ? 'bg-white text-[#12263a] shadow-xs'
                  : 'text-[#506274] hover:text-[#12263a]'
              }`}
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isStaff ? 'Intake Desk' : 'Submit Packet'}</span>
            </button>

            {isStaff && (
              <button
                type="button"
                onClick={() => onNavigate('approved')}
                aria-current={activeTab === 'approved' ? 'page' : undefined}
                className={`btn-tactile inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${
                  activeTab === 'approved'
                    ? 'bg-white text-[#12263a] shadow-xs'
                    : 'text-[#506274] hover:text-[#12263a]'
                }`}
              >
                <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Approved</span>
                <span className="rounded-full bg-[#e6f4f1] px-1.5 font-mono-code text-[10px] text-[#0e6659]">
                  {approvedCount}
                </span>
              </button>
            )}
          </nav>

          {/* Session & Environment Badges */}
          <div className="flex shrink-0 items-center gap-1.5">
            {meta && (
              <>
                <span
                  className="hidden rounded-full border border-[#e4ddd0] bg-white px-2 py-0.5 font-mono-code text-[11px] text-[#4a5d6e] md:inline-flex"
                  title="Fixed evaluation date from demo_policy.json"
                >
                  {meta.asOfDate}
                </span>
                <ExecutionModePill mode={meta.ai.executionMode} compact />
              </>
            )}

            <div className="flex items-center gap-1.5 rounded-full border border-[#e4ddd0] bg-white py-0.5 pr-1 pl-2">
              <UserCircle2 className="h-3.5 w-3.5 text-[#4a5d6e]" aria-hidden="true" />
              <div className="max-w-[130px] truncate text-left leading-tight">
                <div className="truncate text-[11px] font-semibold text-[#12263a]">
                  {user.name.split(' (')[0]}
                </div>
                <div className="font-mono-code text-[9px] uppercase text-[#0e6659]">
                  {user.role}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="btn-tactile rounded-full p-1 text-[#506274] hover:bg-[#f6f3ec] hover:text-[#12263a]"
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">{children}</main>
    </div>
  );
}
