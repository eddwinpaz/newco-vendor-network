import type { SessionUser, VendorSummary } from '@newco/shared';
import {
  AlertTriangle,
  ArrowRight,
  FilePlus2,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import { VendorStatusBadge } from '../../components/ProvenanceBadge.js';
import { formatShortDateTime } from '../../utils/format.js';

export function ReviewQueuePage({
  user,
  vendors,
  loading,
  onSelectVendor,
  onGoToIntake,
}: {
  user: SessionUser;
  vendors: VendorSummary[];
  loading: boolean;
  onSelectVendor: (vendorId: string) => void;
  onGoToIntake: () => void;
}) {
  const isStaff = user.role === 'staff';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#12263a]">
            {isStaff ? 'Staff Vendor Review Queue' : 'My Vendor Profile & Drafts'}
          </h1>
          <p className="mt-1 text-sm text-[#506274]">
            {isStaff
              ? 'Inspect AI-prepared drafts against verbatim packet evidence, verify credentials, log corrections, and approve Harbor Island vendors.'
              : 'View your own vendor record status, refine draft fields before approval, or submit an updated intake packet.'}
          </p>
        </div>

        <button
          type="button"
          onClick={onGoToIntake}
          className="btn-tactile inline-flex items-center gap-2 rounded-xl bg-[#0e6659] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0a4f45]"
        >
          <FilePlus2 className="h-4 w-4" aria-hidden="true" />
          {isStaff ? 'Paste Vendor Packet (e.g. VN-003)' : 'Submit New Intake Packet'}
        </button>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#e4ddd0] bg-white p-10 text-center text-sm text-[#506274]">
          Loading vendor records...
        </div>
      ) : vendors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfc6b5] bg-white p-10 text-center">
          <p className="font-editorial text-xl text-[#12263a]">No vendor records yet</p>
          <p className="mt-1 text-xs text-[#506274]">
            Start by pasting a vendor intake packet to generate an evidence-linked draft.
          </p>
          <button
            type="button"
            onClick={onGoToIntake}
            className="btn-tactile mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#0e6659] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0a4f45]"
          >
            Open Intake Desk
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5">
          {vendors.map((v) => {
            const hasConflicts = (v.conflictCount ?? 0) > 0;
            const hasFlags = (v.flagCount ?? 0) > 0;
            return (
              <article
                key={v.id}
                className="card-hover rounded-2xl border bg-white p-5"
                style={{
                  borderColor: hasConflicts
                    ? 'var(--danger-border)'
                    : 'var(--border-hairline)',
                  boxShadow: 'var(--shadow-card)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-editorial text-xl font-medium text-[#12263a]">
                        {v.companyName || `Untitled Draft (${v.id})`}
                      </h2>
                      <VendorStatusBadge status={v.status} />
                      {v.serviceCategory && (
                        <span className="rounded-md bg-[#efebe2] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#12263a]">
                          {v.serviceCategory}
                        </span>
                      )}
                      {v.latestPacketId && (
                        <span className="font-mono-code text-[11px] text-[#6f7f8f]">
                          Packet {v.latestPacketId}
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#506274]">
                      <span>
                        Contact:{' '}
                        <strong className="font-medium text-[#12263a]">
                          {v.contactName || 'Pending'}
                        </strong>
                        {v.contactEmail ? ` · ${v.contactEmail}` : ''}
                      </span>

                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
                        {v.serviceAreas.length > 0
                          ? v.serviceAreas.join(', ')
                          : 'Service area unstated'}
                      </span>

                      <span className="font-mono-code text-[11px] text-[#6f7f8f]">
                        Updated {formatShortDateTime(v.updatedAt)}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {hasConflicts && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#fecdca] bg-[#fef3f2] px-2.5 py-1 text-xs font-semibold text-[#b42318]">
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        {v.conflictCount} Conflict{v.conflictCount === 1 ? '' : 's'}
                      </span>
                    )}
                    {!hasConflicts && hasFlags && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-[#e5bd73] bg-[#fef6e4] px-2.5 py-1 text-xs font-medium text-[#8f4707]">
                        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                        {v.flagCount} Review Note{v.flagCount === 1 ? '' : 's'}
                      </span>
                    )}

                    <button
                      type="button"
                      onClick={() => onSelectVendor(v.id)}
                      className="btn-tactile inline-flex items-center gap-1.5 rounded-xl border border-[#12263a] bg-[#12263a] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1c3954]"
                    >
                      <span>{isStaff ? 'Open Review Desk' : 'View / Edit Draft'}</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
