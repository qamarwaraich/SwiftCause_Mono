'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Building2,
  CheckCircle2,
  XCircle,
  MessageSquare,
  ClipboardCheck,
  Loader2,
  AlertCircle,
  ChevronRight,
  AlertTriangle,
  Info,
  Ban,
  ChevronLeft,
  Search,
  X,
} from 'lucide-react';
import { Screen, AdminSession, Permission, OrgApplicant } from '../../shared/types';
import type {
  RegisteredNation,
  EntityType,
  ContactRole,
  GiftAidRegistered,
  PrimarySetting,
  EstimatedMonthlyVolumeBand,
} from '../../shared/types';
import { AdminLayout } from './AdminLayout';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '../../shared/ui/dialog';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { Textarea } from '../../shared/ui/textarea';
import { Input } from '../../shared/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../../shared/ui/select';
import { approvalsApi } from '../../features/org-approvals';
import { useApprovals } from '../../features/org-approvals/hooks/useApprovals';
import { useToast } from '../../shared/ui/ToastProvider';

interface ApprovalsViewProps {
  onNavigate: (screen: Screen) => void;
  onLogout: () => void;
  userSession: AdminSession;
  hasPermission: (permission: Permission) => boolean;
}

type PendingAction =
  | { type: 'approve'; orgId: string; orgName: string }
  | { type: 'reject'; orgId: string; orgName: string }
  | { type: 'request_info'; orgId: string; orgName: string };

// ─── Label maps ───────────────────────────────────────────────────────────────

const REGISTERED_NATION_LABELS: Record<RegisteredNation, string> = {
  england_wales: 'England & Wales',
  scotland: 'Scotland',
  northern_ireland: 'Northern Ireland',
};

const ENTITY_TYPE_LABELS: Record<EntityType, string> = {
  registered_charity: 'Registered Charity',
  cio: 'CIO',
  cic: 'CIC',
  other: 'Other',
};

const CONTACT_ROLE_LABELS: Record<ContactRole, string> = {
  trustee: 'Trustee',
  ceo: 'CEO',
  treasurer: 'Treasurer',
  fundraising: 'Fundraising',
  ops: 'Operations',
  other: 'Other',
};

const GIFT_AID_LABELS: Record<GiftAidRegistered, string> = {
  yes: 'Yes',
  no: 'No',
  dont_know: "Don't Know",
};

const PRIMARY_SETTING_LABELS: Record<PrimarySetting, string> = {
  mosque: 'Mosque',
  church: 'Church',
  temple: 'Temple',
  scout: 'Scout Group',
  pta: 'PTA',
  charity_shop: 'Charity Shop',
  events: 'Events',
  other: 'Other',
};

const VOLUME_BAND_LABELS: Record<EstimatedMonthlyVolumeBand, string> = {
  '0_500': '£0–£500',
  '500_2k': '£500–£2k',
  '2k_10k': '£2k–£10k',
  '10k_plus': '£10k+',
};

const formatDate = (iso: string | undefined): string => {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

// ─── Email validation ─────────────────────────────────────────────────────────

const FREE_EMAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'yahoo.co.uk',
  'hotmail.com',
  'hotmail.co.uk',
  'outlook.com',
  'icloud.com',
  'live.com',
  'msn.com',
];

function isFreeEmail(email: string): boolean {
  const domain = email.toLowerCase().split('@')[1] ?? '';
  return FREE_EMAIL_DOMAINS.includes(domain);
}

function emailDomainMatchesWebsite(email: string, website: string): boolean {
  try {
    const emailDomain = email.toLowerCase().split('@')[1] ?? '';
    const url = website.startsWith('http') ? website : `https://${website}`;
    const siteDomain = new URL(url).hostname.replace(/^www\./, '');
    const emailBase = emailDomain.split('.').slice(-2).join('.');
    const siteBase = siteDomain.split('.').slice(-2).join('.');
    return emailBase === siteBase;
  } catch {
    return true;
  }
}

function hasEmailWarning(applicant: OrgApplicant): boolean {
  const email = applicant.contact_work_email ?? '';
  if (!email) return false;
  if (isFreeEmail(email)) return true;
  if (applicant.website && !emailDomainMatchesWebsite(email, applicant.website)) return true;
  return false;
}

// ─── Validation signal layer ──────────────────────────────────────────────────
// Purely observational — signals describe data patterns, never advise the reviewer.

type HintSignal = { level: 'info' | 'warning'; message: string };

const sig = {
  info: (message: string): HintSignal => ({ level: 'info', message }),
  warn: (message: string): HintSignal => ({ level: 'warning', message }),
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const POSTCODE_REGEX = /^[A-Z]{1,2}\d[A-Z\d]? ?\d[A-Z]{2}$/i;
const CHARITY_NUMBER_REGEX_EW = /^\d{6,7}$/;
const CHARITY_NUMBER_REGEX_SC = /^SC\d{6}$/i;

const MSG_NOT_PROVIDED = 'Not provided';
const MSG_EMAIL_FORMAT = 'Format differs from typical email pattern';
const MSG_PUBLIC_DOMAIN = 'Uses public email domain';
const MSG_WEBSITE_DOMAIN = 'Domain differs from registered website';
const MSG_PHONE_FORMAT = 'Format differs from typical pattern';
const MSG_POSTCODE_FORMAT = 'Format differs from typical UK pattern';
const MSG_CHARITY_FORMAT = 'Does not match standard UK charity formats';

function capSectionWarnings<K extends string>(
  hints: Record<K, HintSignal | undefined>,
  maxWarnings = 2,
): Record<K, HintSignal | undefined> {
  let count = 0;
  const result = {} as Record<K, HintSignal | undefined>;
  for (const key of Object.keys(hints) as K[]) {
    const hint = hints[key];
    if (hint?.level === 'warning' && count >= maxWarnings) {
      result[key] = undefined;
    } else {
      if (hint?.level === 'warning') count++;
      result[key] = hint;
    }
  }
  return result;
}

// ─── DataField ────────────────────────────────────────────────────────────────

function DataField({
  label,
  value,
  successIndicator = false,
  hint,
}: {
  label: string;
  value: string | undefined | null;
  successIndicator?: boolean;
  hint?: HintSignal;
}) {
  return (
    <div>
      <p className="mb-1 text-[11px] font-medium uppercase tracking-[0.07em] text-slate-400">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <p className="text-sm font-medium leading-snug text-slate-900">
          {value || <span className="font-normal text-slate-400">—</span>}
        </p>
        {successIndicator && value && !hint && (
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
        )}
        {hint?.level === 'warning' && value && (
          <AlertTriangle
            className="h-3.5 w-3.5 shrink-0 text-amber-500"
            strokeWidth={2}
            aria-hidden="true"
          />
        )}
      </div>
      {hint && (
        <p
          className={`mt-0.5 text-[11px] leading-snug ${
            hint.level === 'warning' ? 'text-amber-600/70' : 'text-slate-400'
          }`}
        >
          {hint.message}
        </p>
      )}
    </div>
  );
}

// ─── Section ─────────────────────────────────────────────────────────────────
// Flat content section separated by an explicit <hr> above it.
// The first section sets divider={false} to suppress the leading rule.

function Section({
  title,
  titleId,
  divider = true,
  children,
}: {
  title: string;
  titleId: string;
  divider?: boolean;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={titleId}>
      {divider && <hr className="border-slate-100" />}
      <div className={divider ? 'py-4' : 'pb-4'}>
        <h3
          id={titleId}
          className="mb-3 text-[11px] font-medium uppercase tracking-[0.08em] text-slate-400"
        >
          {title}
        </h3>
        {children}
      </div>
    </section>
  );
}

// ─── ApplicantCard ────────────────────────────────────────────────────────────

function ApplicantCard({
  applicant,
  isSelected,
  onClick,
}: {
  applicant: OrgApplicant;
  isSelected: boolean;
  onClick: () => void;
}) {
  const displayName = applicant.legal_name || applicant.name || 'Unnamed Organisation';
  const entityLabel = applicant.entity_type
    ? (ENTITY_TYPE_LABELS[applicant.entity_type] ?? applicant.entity_type)
    : null;

  const isRejected = applicant.approval_status === 'rejected';

  return (
    <button
      onClick={onClick}
      className={`min-h-11 w-full border-l-[3px] px-4 py-3 text-left transition-all duration-150 focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-inset ${
        isSelected
          ? isRejected
            ? 'border-l-red-400 bg-[#f8f8f8] shadow-[5px_5px_12px_#d1d5db,-5px_-5px_12px_#ffffff]'
            : 'border-l-emerald-500 bg-[#f8f8f8] shadow-[5px_5px_12px_#d1d5db,-5px_-5px_12px_#ffffff]'
          : 'border-l-transparent hover:border-l-slate-200 hover:bg-slate-50/70'
      }`}
      aria-pressed={isSelected}
      aria-label={`Review ${displayName}`}
    >
      <div className="flex items-center justify-between gap-2">
        <p
          className={`truncate text-[15px] leading-snug text-slate-900 ${
            isSelected ? 'font-bold' : 'font-semibold'
          }`}
        >
          {displayName}
        </p>
        <ChevronRight
          className={`h-4 w-4 shrink-0 transition-colors ${
            isSelected ? 'text-slate-500' : 'text-slate-300'
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>
      <div className="mt-1.5 flex items-center text-xs text-slate-400">
        {applicant.charity_number && (
          <>
            <span className="font-mono">#{applicant.charity_number}</span>
            {(entityLabel || applicant.createdAt) && (
              <span className="mx-2 text-slate-200" aria-hidden="true">
                |
              </span>
            )}
          </>
        )}
        {entityLabel && (
          <>
            <span>{entityLabel}</span>
            {applicant.createdAt && (
              <span className="mx-2 text-slate-200" aria-hidden="true">
                |
              </span>
            )}
          </>
        )}
        {applicant.createdAt && <span>{formatDate(applicant.createdAt)}</span>}
      </div>
    </button>
  );
}

// ─── ApplicantDetailPanel ─────────────────────────────────────────────────────

function ApplicantDetailPanel({
  applicant,
  onApprove,
  onReject,
  onRequestInfo,
  onBack,
}: {
  applicant: OrgApplicant;
  onApprove: () => void;
  onReject: () => void;
  onRequestInfo: () => void;
  onBack: () => void;
}) {
  const displayName = applicant.legal_name || applicant.name || 'Unnamed Organisation';
  const emailWarning = hasEmailWarning(applicant);

  const emailValue = applicant.contact_work_email ?? '';
  const phoneValue = applicant.contact_phone ?? '';
  const postcodeValue = applicant.registered_postcode ?? '';
  const charityNumberValue = applicant.charity_number ?? '';

  const identitySignals = capSectionWarnings({
    legalName: !applicant.legal_name && !applicant.name ? sig.info(MSG_NOT_PROVIDED) : undefined,
    entityType: !applicant.entity_type ? sig.info(MSG_NOT_PROVIDED) : undefined,
    postcode: !postcodeValue
      ? sig.info(MSG_NOT_PROVIDED)
      : !POSTCODE_REGEX.test(postcodeValue)
        ? sig.warn(MSG_POSTCODE_FORMAT)
        : undefined,
    charityNumber: !charityNumberValue
      ? sig.info(MSG_NOT_PROVIDED)
      : !CHARITY_NUMBER_REGEX_EW.test(charityNumberValue) &&
          !CHARITY_NUMBER_REGEX_SC.test(charityNumberValue)
        ? sig.warn(MSG_CHARITY_FORMAT)
        : undefined,
    nation: !applicant.registered_nation ? sig.info(MSG_NOT_PROVIDED) : undefined,
  });

  const contactSignals = capSectionWarnings({
    fullName: !applicant.contact_full_name ? sig.info(MSG_NOT_PROVIDED) : undefined,
    role: !applicant.contact_role ? sig.info(MSG_NOT_PROVIDED) : undefined,
    email: !emailValue
      ? sig.info(MSG_NOT_PROVIDED)
      : !EMAIL_REGEX.test(emailValue)
        ? sig.warn(MSG_EMAIL_FORMAT)
        : isFreeEmail(emailValue)
          ? sig.info(MSG_PUBLIC_DOMAIN)
          : emailWarning
            ? sig.warn(MSG_WEBSITE_DOMAIN)
            : undefined,
    phone: !phoneValue
      ? sig.info(MSG_NOT_PROVIDED)
      : !/^\+?[1-9]\d{7,14}$/.test(phoneValue.replace(/[\s\-()]/g, ''))
        ? sig.warn(MSG_PHONE_FORMAT)
        : undefined,
  });

  const complianceSignals = capSectionWarnings({
    giftAid: !applicant.gift_aid_registered ? sig.info(MSG_NOT_PROVIDED) : undefined,
    hmrc: !applicant.hmrc_charity_reference ? sig.info(MSG_NOT_PROVIDED) : undefined,
    primarySetting: !applicant.primary_setting ? sig.info(MSG_NOT_PROVIDED) : undefined,
    volumeBand: !applicant.estimated_monthly_volume_band ? sig.info(MSG_NOT_PROVIDED) : undefined,
  });

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Mobile back button ── */}
      <div className="shrink-0 md:hidden">
        <button
          onClick={onBack}
          className="flex w-full items-center gap-1.5 px-5 py-3 text-sm font-medium text-slate-500 hover:text-slate-700"
          aria-label="Back to application list"
        >
          <ChevronLeft className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
          All Applications
        </button>
        <hr className="border-slate-100" />
      </div>

      {/* ── Header ── */}
      <div className="shrink-0 px-8 pb-0 pt-4">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <Building2
                className="h-5 w-5 shrink-0 text-slate-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h2 className="truncate text-[22px] font-bold tracking-tight text-slate-900">
                {displayName}
              </h2>
            </div>
            <div className="mt-1 flex items-center text-sm text-slate-500">
              {applicant.charity_number && (
                <>
                  <span className="font-semibold text-slate-700">#{applicant.charity_number}</span>
                  <span className="mx-2.5 text-slate-300" aria-hidden="true">
                    |
                  </span>
                </>
              )}
              {applicant.entity_type && (
                <>
                  <span>{ENTITY_TYPE_LABELS[applicant.entity_type] ?? applicant.entity_type}</span>
                  <span className="mx-2.5 text-slate-300" aria-hidden="true">
                    |
                  </span>
                </>
              )}
              <span>Submitted {formatDate(applicant.createdAt)}</span>
            </div>
          </div>
          {applicant.approval_status === 'rejected' ? (
            <Badge className="mt-1 shrink-0 border-red-200 bg-red-50 text-red-700">Rejected</Badge>
          ) : applicant.approval_status === 'approved_kyc_pending' ? (
            <Badge className="mt-1 shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700">
              Approved
            </Badge>
          ) : applicant.info_requested_at ? (
            <Badge className="mt-1 shrink-0 border-blue-200 bg-blue-50 text-blue-700">
              Info Requested
            </Badge>
          ) : (
            <Badge className="mt-1 shrink-0 border-amber-200 bg-amber-50 text-amber-700">
              Pending Review
            </Badge>
          )}
        </div>
      </div>

      {/* ── Scrollable content ── */}
      <div className="flex-1 overflow-y-auto px-8 pb-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="max-w-2xl">
          <Section title="Identity" titleId="section-identity" divider={false}>
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <DataField
                label="Legal Name"
                value={applicant.legal_name || applicant.name}
                hint={identitySignals.legalName}
              />
              <DataField
                label="Entity Type"
                value={
                  applicant.entity_type
                    ? (ENTITY_TYPE_LABELS[applicant.entity_type] ?? applicant.entity_type)
                    : undefined
                }
                hint={identitySignals.entityType}
              />
              <DataField
                label="Registered Postcode"
                value={applicant.registered_postcode}
                successIndicator={!!postcodeValue && !identitySignals.postcode}
                hint={identitySignals.postcode}
              />
              <DataField
                label="Charity Number"
                value={applicant.charity_number}
                successIndicator={!!charityNumberValue && !identitySignals.charityNumber}
                hint={identitySignals.charityNumber}
              />
              <DataField
                label="Registered Nation"
                value={
                  applicant.registered_nation
                    ? (REGISTERED_NATION_LABELS[applicant.registered_nation] ??
                      applicant.registered_nation)
                    : undefined
                }
                hint={identitySignals.nation}
              />
              {applicant.website && <DataField label="Website" value={applicant.website} />}
            </div>
          </Section>

          <Section title="Responsible Person" titleId="section-contact">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <DataField
                label="Full Name"
                value={applicant.contact_full_name}
                hint={contactSignals.fullName}
              />
              <DataField
                label="Role"
                value={
                  applicant.contact_role
                    ? (CONTACT_ROLE_LABELS[applicant.contact_role] ?? applicant.contact_role)
                    : undefined
                }
                hint={contactSignals.role}
              />
              <DataField
                label="Work Email"
                value={applicant.contact_work_email}
                hint={contactSignals.email}
              />
              <DataField
                label="Phone"
                value={applicant.contact_phone}
                hint={contactSignals.phone}
              />
            </div>
          </Section>

          <Section title="Compliance & Risk" titleId="section-compliance">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 sm:grid-cols-2">
              <DataField
                label="Gift Aid Registered"
                value={
                  applicant.gift_aid_registered
                    ? (GIFT_AID_LABELS[applicant.gift_aid_registered] ??
                      applicant.gift_aid_registered)
                    : undefined
                }
                hint={complianceSignals.giftAid}
              />
              <DataField
                label="HMRC Reference"
                value={applicant.hmrc_charity_reference ?? undefined}
                successIndicator={!!applicant.hmrc_charity_reference}
                hint={complianceSignals.hmrc}
              />
              <DataField
                label="Primary Setting"
                value={
                  applicant.primary_setting
                    ? (PRIMARY_SETTING_LABELS[applicant.primary_setting] ??
                      applicant.primary_setting)
                    : undefined
                }
                hint={complianceSignals.primarySetting}
              />
              <DataField
                label="Est. Monthly Volume"
                value={
                  applicant.estimated_monthly_volume_band
                    ? (VOLUME_BAND_LABELS[applicant.estimated_monthly_volume_band] ??
                      applicant.estimated_monthly_volume_band)
                    : undefined
                }
                hint={complianceSignals.volumeBand}
              />
            </div>
          </Section>
        </div>
      </div>

      {/* ── Footer: action bar (pending) or status strip (rejected/approved) ── */}
      {applicant.approval_status === 'rejected' ? (
        <div className="shrink-0 border-t border-red-100 bg-red-50/60 px-6 py-4">
          <div className="flex items-start gap-3">
            <Ban
              className="mt-0.5 h-4 w-4 shrink-0 text-red-400"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-widest text-red-400">
                Rejection Reason
              </p>
              <p className="mt-1 text-sm leading-relaxed text-red-700">
                {applicant.rejection_reason || 'No reason recorded.'}
              </p>
            </div>
          </div>
        </div>
      ) : applicant.approval_status === 'approved_kyc_pending' ? (
        <div className="shrink-0 border-t border-emerald-100 bg-emerald-50/60 px-6 py-4">
          <div className="flex items-start gap-3">
            <CheckCircle2
              className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-widest text-emerald-500">
                Approved — KYC Pending
              </p>
              <p className="mt-1 text-sm leading-relaxed text-emerald-700">
                This organisation has been approved. Identity verification is still in progress.
              </p>
            </div>
          </div>
        </div>
      ) : (
        <div className="shrink-0 flex items-center justify-between border-t border-slate-100 bg-white px-6 py-3 shadow-[0_-1px_8px_0_rgba(15,23,42,0.06)]">
          {/* Keyboard shortcut hints — desktop only */}
          <div
            className="hidden items-center gap-4 text-xs text-slate-400 md:flex"
            aria-hidden="true"
          >
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                A
              </kbd>
              <span>Approve</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                R
              </kbd>
              <span>Reject</span>
            </span>
            <span className="flex items-center gap-1.5">
              <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-500">
                I
              </kbd>
              <span>Info</span>
            </span>
          </div>

          {/* Action buttons */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              onClick={onRequestInfo}
              className="min-h-9 gap-2 border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-700"
              aria-label={`Request more information from ${displayName}`}
              aria-keyshortcuts="I"
            >
              <Info className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Request Info
            </Button>

            <Button
              variant="outline"
              onClick={onReject}
              className="min-h-9 gap-2 border border-red-400! bg-transparent text-red-600 hover:border-red-500! hover:bg-red-50 hover:text-red-700"
              aria-label={`Reject ${displayName}`}
              aria-keyshortcuts="R"
            >
              <Ban className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Reject
            </Button>

            <Button
              onClick={onApprove}
              className="min-h-9 gap-2 bg-emerald-800 text-white hover:bg-emerald-900 focus-visible:outline-emerald-900"
              aria-label={`Approve ${displayName}`}
              aria-keyshortcuts="A"
            >
              <CheckCircle2 className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Approve
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── ScrollSentinel ───────────────────────────────────────────────────────────

function ScrollSentinel({ onVisible, loading }: { onVisible: () => void; loading: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !loading) onVisible();
      },
      { threshold: 0.1 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [onVisible, loading]);
  return (
    <div ref={ref} className="flex h-8 items-center justify-center" aria-hidden="true">
      {loading && <Loader2 className="h-4 w-4 animate-spin text-slate-300" strokeWidth={1.5} />}
    </div>
  );
}

// ─── ApprovalsView ────────────────────────────────────────────────────────────

export function ApprovalsView({
  onNavigate,
  onLogout,
  userSession,
  hasPermission,
}: ApprovalsViewProps) {
  const {
    pendingApplicants,
    pendingLoading,
    pendingFetching,
    pendingError,
    pendingHasMore,
    loadMorePending,
    approvedApplicants,
    approvedLoading,
    approvedFetching,
    approvedError,
    approvedHasMore,
    loadMoreApproved,
    rejectedApplicants,
    rejectedLoading,
    rejectedFetching,
    rejectedError,
    rejectedHasMore,
    loadMoreRejected,
    optimisticallyApprove,
    optimisticallyReject,
    optimisticallyRequestInfo,
    invalidateAll,
  } = useApprovals();

  const isLoading = pendingLoading || approvedLoading || rejectedLoading;
  const loadError = pendingError || approvedError || rejectedError;

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [requestInfoMessage, setRequestInfoMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [entityTypeFilter, setEntityTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('pending');

  const { showToast } = useToast();

  const isSearching = sidebarSearch.trim().length > 0;

  // Auto-select first item visible in the default 'pending' tab when load completes
  useEffect(() => {
    if (!isLoading && selectedId === null) {
      const firstPending = pendingApplicants.find((a) => !a.info_requested_at);
      setSelectedId(firstPending?.id ?? null);
    }

    // selectedId and pendingApplicants intentionally omitted — effect must only
    // fire on the initial load transition, not re-run on every data change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoading]);

  // When search is active, eagerly load all remaining pages so the query runs
  // over the full dataset rather than only already-loaded pages.
  // loadMore* are stable react-query callbacks — intentionally omitted from deps.
  useEffect(() => {
    if (!isSearching) return;
    if (pendingHasMore && !pendingFetching) loadMorePending();
    if (approvedHasMore && !approvedFetching) loadMoreApproved();
    if (rejectedHasMore && !rejectedFetching) loadMoreRejected();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isSearching,
    pendingHasMore,
    approvedHasMore,
    rejectedHasMore,
    pendingFetching,
    approvedFetching,
    rejectedFetching,
  ]);

  const selectedApplicant =
    [...pendingApplicants, ...rejectedApplicants, ...approvedApplicants].find(
      (a) => a.id === selectedId,
    ) ?? null;

  const openApprove = useCallback(() => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'approve',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  }, [selectedApplicant]);

  const openReject = useCallback(() => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'reject',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  }, [selectedApplicant]);

  const openRequestInfo = useCallback(() => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'request_info',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  }, [selectedApplicant]);

  // On mobile, if the detail panel is open but there's nothing to show, snap back to the list.
  useEffect(() => {
    if (mobileView === 'detail' && !isLoading && !selectedApplicant) {
      setMobileView('list');
    }
  }, [selectedApplicant, mobileView, isLoading]);

  // Keyboard shortcuts: A=Approve, R=Reject, I=Request Info.
  // Disabled when a dialog is open or no applicant is selected.
  useEffect(() => {
    if (!selectedApplicant || pendingAction) return;
    if (
      selectedApplicant.approval_status === 'rejected' ||
      selectedApplicant.approval_status === 'approved_kyc_pending'
    )
      return;
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        openApprove();
      }
      if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        openReject();
      }
      if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        openRequestInfo();
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [selectedApplicant, pendingAction, openApprove, openReject, openRequestInfo]);

  const closeDialog = () => {
    if (isSubmitting) return;
    setPendingAction(null);
    setRejectReason('');
    setRequestInfoMessage('');
    setActionError(null);
  };

  const handleConfirmAction = async () => {
    if (!pendingAction) return;

    if (pendingAction.type === 'reject' && !rejectReason.trim()) {
      setActionError('A rejection reason is required.');
      return;
    }
    if (pendingAction.type === 'request_info' && !requestInfoMessage.trim()) {
      setActionError('A message is required.');
      return;
    }

    setIsSubmitting(true);
    setActionError(null);

    try {
      if (pendingAction.type === 'approve') {
        await approvalsApi.approveOrganisation(pendingAction.orgId);
        showToast(`${pendingAction.orgName} has been approved.`, 'success');
      } else if (pendingAction.type === 'reject') {
        await approvalsApi.rejectOrganisation(pendingAction.orgId, rejectReason.trim());
        showToast(`${pendingAction.orgName} has been rejected.`, 'success');
      } else {
        await approvalsApi.requestOrganisationInfo(pendingAction.orgId, requestInfoMessage.trim());
        showToast('Information request sent.', 'success');
      }

      if (pendingAction.type === 'request_info') {
        optimisticallyRequestInfo(pendingAction.orgId);
      } else {
        // Find next sibling before mutating cache
        const activeList =
          statusFilter === 'info_requested'
            ? pendingApplicants.filter((a) => !!a.info_requested_at)
            : pendingApplicants.filter((a) => !a.info_requested_at);
        const filteredActive = activeList.filter(matchesSearchAndType);
        const currentIdx = filteredActive.findIndex((a) => a.id === pendingAction.orgId);
        const nextSelected =
          filteredActive[currentIdx + 1]?.id ?? filteredActive[currentIdx - 1]?.id ?? null;

        if (selectedApplicant) {
          if (pendingAction.type === 'approve') {
            optimisticallyApprove(selectedApplicant);
          } else {
            optimisticallyReject(selectedApplicant, rejectReason.trim());
          }
        }
        if (selectedId === pendingAction.orgId) {
          setSelectedId(nextSelected);
        }
      }

      closeDialog();
      invalidateAll();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Something went wrong. Please try again.';
      setActionError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const matchesSearchAndType = (a: OrgApplicant) => {
    if (entityTypeFilter !== 'all' && a.entity_type !== entityTypeFilter) return false;
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return true;
    const name = (a.legal_name || a.name || '').toLowerCase();
    const charity = (a.charity_number || '').toLowerCase();
    const email = (a.contact_work_email || '').toLowerCase();
    return name.includes(q) || charity.includes(q) || email.includes(q);
  };

  const handleTabChange = (key: string) => {
    setStatusFilter(key);
    const firstItem =
      key === 'pending'
        ? pendingApplicants.filter((a) => !a.info_requested_at).find(matchesSearchAndType)
        : key === 'info_requested'
          ? pendingApplicants.filter((a) => !!a.info_requested_at).find(matchesSearchAndType)
          : key === 'approved'
            ? approvedApplicants.find(matchesSearchAndType)
            : rejectedApplicants.find(matchesSearchAndType);
    setSelectedId(firstItem?.id ?? null);
  };

  const showPending = isSearching || statusFilter === 'pending';
  const showInfoRequested = isSearching || statusFilter === 'info_requested';
  const showApproved = isSearching || statusFilter === 'approved';
  const showRejected = isSearching || statusFilter === 'rejected';

  const filteredPending = showPending
    ? pendingApplicants.filter((a) => !a.info_requested_at).filter(matchesSearchAndType)
    : [];
  const filteredInfoRequested = showInfoRequested
    ? pendingApplicants.filter((a) => !!a.info_requested_at).filter(matchesSearchAndType)
    : [];
  const filteredApproved = showApproved ? approvedApplicants.filter(matchesSearchAndType) : [];
  const filteredRejected = showRejected ? rejectedApplicants.filter(matchesSearchAndType) : [];

  const totalVisible =
    filteredPending.length +
    filteredInfoRequested.length +
    filteredApproved.length +
    filteredRejected.length;

  const pendingCount = pendingApplicants.filter((a) => !a.info_requested_at).length;
  const headerSubtitle =
    !isLoading && !loadError
      ? pendingCount === 1
        ? '1 application pending review'
        : `${pendingCount} applications pending review`
      : undefined;

  return (
    <AdminLayout
      onNavigate={onNavigate}
      onLogout={onLogout}
      userSession={userSession}
      hasPermission={hasPermission}
      activeScreen="admin-approvals"
      headerTitle="Approvals"
      headerSubtitle={headerSubtitle}
      contentBackground="bg-[#F3F1EA]"
      headerClassName="pb-0"
    >
      {/* Screen reader live region */}
      <div aria-live="polite" aria-atomic="true" className="sr-only">
        {selectedApplicant
          ? `Reviewing ${selectedApplicant.legal_name || selectedApplicant.name || 'unnamed organisation'}`
          : ''}
      </div>

      {/* ── Floating Workspace ──
          The outer div is the slate-50 canvas that fills the full content area.
          The inner div is the white workspace card with rounded top corners — its
          top-left and top-right radii reveal the slate-50 canvas behind them,
          creating the "floating" curve. The header above (transparent, pb-6) gives
          breathing room so the curve registers visually before the workspace begins. */}
      <div className="flex h-full flex-col bg-[#F3F1EA]">
        <div className="flex min-h-0 flex-1 overflow-hidden bg-white shadow-sm">
          {/* Loading */}
          {isLoading && (
            <div className="flex h-full w-full items-center justify-center" aria-busy="true">
              <Loader2
                className="h-8 w-8 animate-spin text-slate-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <span className="sr-only">Loading applications…</span>
            </div>
          )}

          {/* Error */}
          {!isLoading && loadError && (
            <div
              role="alert"
              className="flex h-full w-full flex-col items-center justify-center gap-3 p-8 text-center"
            >
              <AlertCircle
                className="h-10 w-10 text-red-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <p className="text-sm text-slate-600">{loadError}</p>
              <Button variant="outline" onClick={invalidateAll} className="mt-2">
                Retry
              </Button>
            </div>
          )}

          {/* Empty */}
          {!isLoading &&
            !loadError &&
            pendingApplicants.length === 0 &&
            rejectedApplicants.length === 0 &&
            approvedApplicants.length === 0 && (
              <div className="flex h-full w-full flex-col items-center justify-center gap-4 p-8 text-center">
                <ClipboardCheck
                  className="h-12 w-12 text-slate-300"
                  strokeWidth={1.5}
                  aria-hidden="true"
                />
                <h2 className="text-lg font-semibold text-slate-700">No applications pending</h2>
                <p className="max-w-xs text-sm text-slate-400">
                  New organisation applications will appear here for review.
                </p>
              </div>
            )}

          {/* ── Two-panel layout ── */}
          {!isLoading &&
            !loadError &&
            (pendingApplicants.length > 0 ||
              rejectedApplicants.length > 0 ||
              approvedApplicants.length > 0) && (
              <div className="flex h-full w-full overflow-hidden">
                {/* Queue list */}
                <aside
                  aria-label="Pending applications"
                  className={`shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-80 ${
                    mobileView === 'list' ? 'flex w-full' : 'hidden'
                  }`}
                >
                  {/* Search + entity type filter */}
                  <div className="shrink-0 space-y-2 border-b border-slate-100 px-3 py-3">
                    <div className="relative">
                      <Search
                        className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                        strokeWidth={1.5}
                        aria-hidden="true"
                      />
                      <Input
                        type="search"
                        placeholder="Search organisations…"
                        value={sidebarSearch}
                        onChange={(e) => setSidebarSearch(e.target.value)}
                        className="h-8 rounded-lg border-slate-200 pl-8 pr-7 text-sm focus:border-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0"
                        aria-label="Search applications"
                      />
                      {sidebarSearch && (
                        <button
                          onClick={() => setSidebarSearch('')}
                          className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-600 focus-visible:ring-2 focus-visible:ring-emerald-600"
                          aria-label="Clear search"
                        >
                          <X className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                    <Select value={entityTypeFilter} onValueChange={setEntityTypeFilter}>
                      <SelectTrigger className="h-8 rounded-lg border-slate-200 text-xs focus:border-slate-400 focus:ring-0 focus:ring-offset-0">
                        <SelectValue placeholder="All types" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All types</SelectItem>
                        {Object.entries(ENTITY_TYPE_LABELS).map(([value, label]) => (
                          <SelectItem key={value} value={value}>
                            {label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Status tabs */}
                  {(() => {
                    const pendingCount = pendingApplicants.filter(
                      (a) => !a.info_requested_at,
                    ).length;
                    const infoCount = pendingApplicants.filter((a) => !!a.info_requested_at).length;
                    const approvedCount = approvedApplicants.length;
                    const rejectedCount = rejectedApplicants.length;

                    const tabs = [
                      {
                        key: 'pending',
                        label: 'Pending',
                        count: pendingCount,
                        activeColor: 'border-amber-500 text-amber-700',
                        badgeColor: 'bg-amber-100 text-amber-700',
                      },
                      {
                        key: 'info_requested',
                        label: 'Info',
                        count: infoCount,
                        activeColor: 'border-blue-500 text-blue-700',
                        badgeColor: 'bg-blue-100 text-blue-700',
                      },
                      {
                        key: 'approved',
                        label: 'Approved',
                        count: approvedCount,
                        activeColor: 'border-emerald-500 text-emerald-700',
                        badgeColor: 'bg-emerald-100 text-emerald-700',
                      },
                      {
                        key: 'rejected',
                        label: 'Rejected',
                        count: rejectedCount,
                        activeColor: 'border-red-500 text-red-700',
                        badgeColor: 'bg-red-100 text-red-600',
                      },
                    ] as const;

                    return (
                      <div
                        className="shrink-0 flex border-b border-slate-200"
                        role="tablist"
                        aria-label="Filter by status"
                      >
                        {tabs.map((tab) => {
                          const isActive = statusFilter === tab.key;
                          return (
                            <button
                              key={tab.key}
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => handleTabChange(tab.key)}
                              className={`flex flex-1 flex-col items-center gap-1 border-b-2 px-1 py-2.5 text-center transition-colors focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                                isActive
                                  ? tab.activeColor
                                  : 'border-transparent text-slate-500 hover:text-slate-700'
                              }`}
                            >
                              <span className="text-[11px] font-medium leading-none">
                                {tab.label}
                              </span>
                              <span
                                className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${isActive ? tab.badgeColor : 'bg-slate-100 text-slate-500'}`}
                              >
                                {tab.count}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                    {/* No results */}
                    {totalVisible === 0 && (
                      <div className="flex flex-col items-center justify-center gap-2 px-5 py-10 text-center">
                        <Search
                          className="h-8 w-8 text-slate-200"
                          strokeWidth={1.5}
                          aria-hidden="true"
                        />
                        <p className="text-sm text-slate-400">
                          No applications match your filters.
                        </p>
                        <button
                          onClick={() => {
                            setSidebarSearch('');
                            setEntityTypeFilter('all');
                          }}
                          className="mt-1 text-xs font-medium text-emerald-700 hover:underline focus-visible:ring-2 focus-visible:ring-emerald-600"
                        >
                          Clear filters
                        </button>
                      </div>
                    )}

                    {/* Pending Review section */}
                    {filteredPending.length > 0 && (
                      <>
                        <div className="sticky top-0 z-10 bg-white px-5 py-3">
                          <div className="flex items-center gap-2">
                            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                              Pending Review
                            </h2>
                            <span
                              className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700"
                              aria-label={`${filteredPending.length} pending`}
                            >
                              {filteredPending.length}
                            </span>
                          </div>
                        </div>
                        <div role="list" aria-label="Pending applications">
                          {filteredPending.map((applicant) => (
                            <div role="listitem" key={applicant.id}>
                              <ApplicantCard
                                applicant={applicant}
                                isSelected={applicant.id === selectedId}
                                onClick={() => {
                                  setSelectedId(applicant.id);
                                  setMobileView('detail');
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {/* Info Requested section */}
                    {filteredInfoRequested.length > 0 && (
                      <>
                        <div
                          className={`sticky top-0 z-10 bg-white px-5 py-3 ${filteredPending.length > 0 ? 'border-t border-slate-100' : ''}`}
                        >
                          <div className="flex items-center gap-2">
                            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                              Info Requested
                            </h2>
                            <span
                              className="rounded-full bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-600"
                              aria-label={`${filteredInfoRequested.length} info requested`}
                            >
                              {filteredInfoRequested.length}
                            </span>
                          </div>
                        </div>
                        <div role="list" aria-label="Info requested applications">
                          {filteredInfoRequested.map((applicant) => (
                            <div role="listitem" key={applicant.id}>
                              <ApplicantCard
                                applicant={applicant}
                                isSelected={applicant.id === selectedId}
                                onClick={() => {
                                  setSelectedId(applicant.id);
                                  setMobileView('detail');
                                }}
                              />
                            </div>
                          ))}
                        </div>
                      </>
                    )}

                    {/* Sentinel for the shared pending stream — placed after both sections so
                        it always mounts when more pages exist, even if one subgroup is empty */}
                    {pendingHasMore && !isSearching && (showPending || showInfoRequested) && (
                      <ScrollSentinel onVisible={loadMorePending} loading={pendingFetching} />
                    )}

                    {/* Approved section */}
                    {filteredApproved.length > 0 && (
                      <>
                        <div
                          className={`sticky top-0 z-10 bg-white px-5 py-3 ${filteredPending.length > 0 || filteredInfoRequested.length > 0 ? 'border-t border-slate-100' : ''}`}
                        >
                          <div className="flex items-center gap-2">
                            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                              Approved
                            </h2>
                            <span
                              className="rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-700"
                              aria-label={`${filteredApproved.length} approved`}
                            >
                              {filteredApproved.length}
                            </span>
                          </div>
                        </div>
                        <div role="list" aria-label="Approved applications">
                          {filteredApproved.map((applicant) => (
                            <div role="listitem" key={applicant.id}>
                              <ApplicantCard
                                applicant={applicant}
                                isSelected={applicant.id === selectedId}
                                onClick={() => {
                                  setSelectedId(applicant.id);
                                  setMobileView('detail');
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        {approvedHasMore && !isSearching && (
                          <ScrollSentinel onVisible={loadMoreApproved} loading={approvedFetching} />
                        )}
                      </>
                    )}

                    {/* Rejected section */}
                    {filteredRejected.length > 0 && (
                      <>
                        <div
                          className={`sticky top-0 z-10 bg-white px-5 py-3 ${filteredPending.length > 0 || filteredInfoRequested.length > 0 || filteredApproved.length > 0 ? 'border-t border-slate-100' : ''}`}
                        >
                          <div className="flex items-center gap-2">
                            <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                              Rejected
                            </h2>
                            <span
                              className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-600"
                              aria-label={`${filteredRejected.length} rejected`}
                            >
                              {filteredRejected.length}
                            </span>
                          </div>
                        </div>
                        <div role="list" aria-label="Rejected applications">
                          {filteredRejected.map((applicant) => (
                            <div role="listitem" key={applicant.id}>
                              <ApplicantCard
                                applicant={applicant}
                                isSelected={applicant.id === selectedId}
                                onClick={() => {
                                  setSelectedId(applicant.id);
                                  setMobileView('detail');
                                }}
                              />
                            </div>
                          ))}
                        </div>
                        {rejectedHasMore && !isSearching && (
                          <ScrollSentinel onVisible={loadMoreRejected} loading={rejectedFetching} />
                        )}
                      </>
                    )}
                  </div>
                </aside>

                {/* Detail panel */}
                <main
                  className={`overflow-hidden bg-white md:flex md:flex-1 md:flex-col ${
                    mobileView === 'detail' ? 'flex flex-1 flex-col' : 'hidden'
                  }`}
                >
                  {selectedApplicant ? (
                    <ApplicantDetailPanel
                      applicant={selectedApplicant}
                      onApprove={openApprove}
                      onReject={openReject}
                      onRequestInfo={openRequestInfo}
                      onBack={() => setMobileView('list')}
                    />
                  ) : (
                    <div className="flex h-full items-center justify-center text-sm text-slate-400">
                      Select an application to review
                    </div>
                  )}
                </main>
              </div>
            )}
        </div>
      </div>

      {/* ── Approve dialog ── */}
      <Dialog open={pendingAction?.type === 'approve'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-lg sm:p-8">
          <DialogHeader className="space-y-3">
            <DialogTitle className="flex items-center gap-2.5 text-xl">
              <CheckCircle2
                className="h-5 w-5 text-emerald-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              Approve Application
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-500">
              This action will approve{' '}
              <strong className="font-semibold text-slate-800">{pendingAction?.orgName}</strong>.
              Their account status will update to 'Approved: KYC Pending', and an automated email
              will be sent to notify the organization.
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              {actionError}
            </p>
          )}
          <DialogFooter className="mt-2 flex-row gap-3">
            <Button
              variant="ghost"
              onClick={closeDialog}
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-700"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-xl bg-emerald-800 hover:bg-emerald-900"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Approving…
                </>
              ) : (
                'Approve'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Reject dialog ── */}
      <Dialog open={pendingAction?.type === 'reject'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-lg sm:p-8">
          <DialogHeader className="space-y-3">
            <DialogTitle className="flex items-center gap-2.5 text-xl">
              <XCircle className="h-5 w-5 text-red-600" strokeWidth={1.5} aria-hidden="true" />
              Reject Application
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-500">
              Please provide a reason for rejecting{' '}
              <strong className="font-semibold text-slate-800">{pendingAction?.orgName}</strong>.
              This explanation will be sent directly to the organization and permanently recorded in
              the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="-mt-1 flex flex-col gap-4">
            <label className="text-base font-medium text-slate-700" htmlFor="reject-reason">
              Rejection Reason{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
              <span className="sr-only">(required)</span>
            </label>
            <Textarea
              id="reject-reason"
              placeholder="Specify the compliance issue or missing criteria..."
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (actionError) setActionError(null);
              }}
              rows={4}
              disabled={isSubmitting}
              className="resize-none rounded-xl border border-slate-200 px-4 py-3 focus:border-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0"
              aria-required="true"
              aria-describedby={actionError ? 'reject-error' : undefined}
            />
          </div>
          {actionError && (
            <p
              id="reject-error"
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {actionError}
            </p>
          )}
          <DialogFooter className="mt-2 flex-row gap-3">
            <Button
              variant="ghost"
              onClick={closeDialog}
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-700"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting || !rejectReason.trim()}
              className="h-11 flex-1 rounded-xl bg-red-600 hover:bg-red-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Rejecting…
                </>
              ) : (
                'Reject'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Request info dialog ── */}
      <Dialog open={pendingAction?.type === 'request_info'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-lg sm:p-8">
          <DialogHeader className="space-y-3">
            <DialogTitle className="flex items-center gap-2.5 text-xl">
              <MessageSquare
                className="h-5 w-5 text-amber-600"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              Request Additional Information
            </DialogTitle>
            <DialogDescription className="text-sm leading-relaxed text-slate-500">
              Specify the details required from{' '}
              <strong className="font-semibold text-slate-800">{pendingAction?.orgName}</strong>.
              Their application will remain in the pending queue until a response is received.
            </DialogDescription>
          </DialogHeader>
          <div className="-mt-1 flex flex-col gap-4">
            <label className="text-base font-medium text-slate-700" htmlFor="request-info-message">
              Message{' '}
              <span aria-hidden="true" className="text-red-500">
                *
              </span>
              <span className="sr-only">(required)</span>
            </label>
            <Textarea
              id="request-info-message"
              placeholder="Detail the exact documentation or clarification needed..."
              value={requestInfoMessage}
              onChange={(e) => {
                setRequestInfoMessage(e.target.value);
                if (actionError) setActionError(null);
              }}
              rows={4}
              disabled={isSubmitting}
              className="resize-none rounded-xl border border-slate-200 px-4 py-3 focus:border-slate-400 focus-visible:ring-0 focus-visible:ring-offset-0"
              aria-required="true"
              aria-describedby={actionError ? 'request-info-error' : undefined}
            />
          </div>
          {actionError && (
            <p
              id="request-info-error"
              role="alert"
              className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700"
            >
              {actionError}
            </p>
          )}
          <DialogFooter className="mt-2 flex-row gap-3">
            <Button
              variant="ghost"
              onClick={closeDialog}
              disabled={isSubmitting}
              className="h-11 flex-1 rounded-xl text-slate-600 hover:bg-slate-100 hover:text-slate-700"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting || !requestInfoMessage.trim()}
              className="h-11 flex-1 rounded-xl bg-amber-600 hover:bg-amber-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                  Sending…
                </>
              ) : (
                'Send Request'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
