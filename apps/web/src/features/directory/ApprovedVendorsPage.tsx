import type { VendorDetail } from '@newco/shared';
import {
  CheckCircle2,
  Clock,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import { PricingBasisCard } from '../../components/PricingBasisCard.js';
import { formatShortDateTime } from '../../utils/format.js';

export function ApprovedVendorsPage({
  vendors,
  loading,
  onSelectVendor,
}: {
  vendors: VendorDetail[];
  loading: boolean;
  onSelectVendor: (vendorId: string) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-editorial text-3xl font-medium text-[#12263a]">
            Approved Harbor Island Vendors
          </h1>
          <p className="mt-1 text-sm text-[#506274]">
            Staff-verified directory. Pricing items retain exact basis and qualifiers so unlike
            units (hourly vs. per visit vs. starting at vs. quote required) are never compared as
            equivalent.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#e4ddd0] bg-white p-10 text-center text-sm text-[#506274]">
          Loading approved directory...
        </div>
      ) : vendors.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#cfc6b5] bg-white p-10 text-center">
          <p className="font-editorial text-xl text-[#12263a]">
            No approved vendors in the directory yet
          </p>
          <p className="mt-1 text-xs text-[#506274]">
            Verify credential evidence and approve eligible vendors from the Staff Review Queue to
            publish them here.
          </p>
        </div>
      ) : (
        <div
          className={`grid grid-cols-1 gap-5 ${
            vendors.length > 1 ? 'lg:grid-cols-2' : 'max-w-3xl'
          }`}
        >
          {vendors.map((v) => (
            <article
              key={v.id}
              className="flex flex-col justify-between rounded-2xl border border-[#a7d7cd] bg-white p-5"
              style={{ boxShadow: 'var(--shadow-card)' }}
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-[#e4ddd0] pb-3.5">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-editorial text-2xl font-medium text-[#12263a]">
                        {v.companyName}
                      </h2>
                      <span className="rounded-md bg-[#efebe2] px-2 py-0.5 font-mono-code text-[11px] font-semibold text-[#12263a]">
                        {v.serviceCategory}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#506274]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#0e6659]" aria-hidden="true" />
                        {v.serviceAreas.join(' · ')}
                      </span>
                      {v.availabilityRegular && (
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3.5 w-3.5 text-[#6f7f8f]" aria-hidden="true" />
                          {v.availabilityRegular}
                        </span>
                      )}
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-full border border-[#a7d7cd] bg-[#e6f4f1] px-2.5 py-1 text-xs font-semibold text-[#0e6659]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Approved
                  </span>
                </div>

                {/* Contact & Emergency */}
                <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-xs text-[#4a5d6e]">
                  <span>
                    <strong className="text-[#12263a]">{v.contactName}</strong>
                  </span>
                  {v.contactEmail && (
                    <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                      <Mail className="h-3 w-3" aria-hidden="true" />
                      {v.contactEmail}
                    </span>
                  )}
                  {v.contactPhone && (
                    <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                      <Phone className="h-3 w-3" aria-hidden="true" />
                      {v.contactPhone}
                    </span>
                  )}
                  {v.availabilityEmergency && (
                    <span>Emergency: {v.availabilityEmergency}</span>
                  )}
                </div>

                {/* Structured Non-Comparable Pricing */}
                <div className="space-y-2">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6f7f8f]">
                    Pricing Terms (Preserved by Basis)
                  </div>
                  <div className="space-y-2">
                    {v.pricingItems.map((item) => (
                      <PricingBasisCard key={item.id} item={item} />
                    ))}
                  </div>
                </div>

                {/* Verified Credentials */}
                <div className="space-y-1.5">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-[#6f7f8f]">
                    Staff-Verified Credentials
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {v.credentials
                      .filter((cred) => cred.verificationStatus === 'verified')
                      .map((cred) => (
                        <div
                          key={cred.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-[#a7d7cd] bg-[#f4fbf9] px-2.5 py-1 text-xs text-[#12263a]"
                        >
                          <ShieldCheck
                            className="h-3.5 w-3.5 text-[#0e6659]"
                            aria-hidden="true"
                          />
                          <span className="font-semibold capitalize">
                            {cred.credentialType}
                          </span>
                          <span className="font-mono-code text-[11px] text-[#0e6659]">
                            {cred.referenceId ?? 'Ref on file'}
                          </span>
                          {cred.expiresOn && (
                            <span className="font-mono-code text-[11px] text-[#506274]">
                              exp {cred.expiresOn}
                            </span>
                          )}
                        </div>
                      ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#e4ddd0] pt-3 text-[11px] text-[#6f7f8f]">
                <span>
                  Approved by{' '}
                  <strong className="text-[#12263a]">
                    {v.approvedByName || v.approvedByUserId}
                  </strong>{' '}
                  · {formatShortDateTime(v.approvedAt)}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectVendor(v.id)}
                  className="font-semibold text-[#0e6659] underline decoration-[#a7d7cd] underline-offset-2 hover:text-[#0a4f45]"
                >
                  Inspect Audit Record
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
