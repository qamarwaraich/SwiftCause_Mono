'use client';

import { useState, useEffect, useCallback } from 'react';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '../../shared/ui/tooltip';
import { Button } from '../../shared/ui/button';
import { Badge } from '../../shared/ui/badge';
import { Textarea } from '../../shared/ui/textarea';
import { approvalsApi } from '../../features/org-approvals';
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

// ─── FieldIndicator type ─────────────────────────────────────────────────────

type FieldIndicator = { type: 'success' } | { type: 'warning'; tooltip: string };

// ─── DataField ────────────────────────────────────────────────────────────────
// Renders a label/value pair with an optional inline trust signal or warning.
// Icons are purely decorative (aria-hidden); the warning tooltip is announced
// via Radix's built-in aria-describedby wiring on the trigger.

function DataField({
  label,
  value,
  indicator = null,
}: {
  label: string;
  value: string | undefined | null;
  indicator?: FieldIndicator | null;
}) {
  return (
    <div>
      {/* text-slate-500 = #64748B → 4.62:1 on white — passes WCAG AA normal text */}
      <p className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </p>
      <div className="flex items-center gap-2">
        <p className="text-base font-medium leading-relaxed text-slate-900">
          {value || <span className="font-normal text-slate-400">—</span>}
        </p>

        {/* Success: small green dot, decorative only */}
        {indicator?.type === 'success' && value && (
          <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
        )}

        {/* Warning: Radix Tooltip wrapping the alert icon.
            TooltipTrigger renders as <button>, giving keyboard focus for free.
            aria-label on trigger gives screen readers the warning text directly;
            the tooltip itself is an additional visual affordance for pointer users. */}
        {indicator?.type === 'warning' && value && (
          <Tooltip>
            <TooltipTrigger
              className="inline-flex shrink-0 items-center rounded-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-500"
              aria-label={`Warning: ${indicator.tooltip}`}
            >
              <AlertTriangle
                className="h-4 w-4 text-amber-500"
                strokeWidth={2}
                aria-hidden="true"
              />
            </TooltipTrigger>
            <TooltipContent
              side="top"
              sideOffset={6}
              className="max-w-[220px] rounded-lg bg-slate-800 px-3 py-2 text-xs font-medium text-white shadow-xl"
            >
              {indicator.tooltip}
            </TooltipContent>
          </Tooltip>
        )}
      </div>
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
      <div className={divider ? 'py-6' : 'pb-6'}>
        <h3
          id={titleId}
          className="mb-5 text-xs font-semibold uppercase tracking-widest text-slate-400"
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
      className={`min-h-[44px] w-full border-l-[3px] px-4 py-3.5 text-left transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-emerald-600 ${
        isSelected
          ? isRejected
            ? 'border-l-red-400 bg-red-50/40'
            : 'border-l-emerald-500 bg-slate-50'
          : 'border-l-transparent hover:border-l-slate-200 hover:bg-slate-50/70'
      }`}
      aria-pressed={isSelected}
      aria-label={`Review ${displayName}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p
            className={`truncate text-sm font-semibold ${
              isSelected ? (isRejected ? 'text-red-700' : 'text-emerald-700') : 'text-slate-800'
            }`}
          >
            {displayName}
          </p>
          {applicant.charity_number ? (
            <p className="mt-0.5 font-mono text-xs text-slate-400">#{applicant.charity_number}</p>
          ) : (
            <p className="mt-0.5 text-xs font-medium text-red-500">No charity number</p>
          )}
        </div>
        <ChevronRight
          className={`mt-0.5 h-4 w-4 shrink-0 transition-colors ${
            isSelected ? (isRejected ? 'text-red-400' : 'text-emerald-500') : 'text-slate-300'
          }`}
          strokeWidth={1.5}
          aria-hidden="true"
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {entityLabel && <span className="text-xs text-slate-400">{entityLabel}</span>}
        {entityLabel && applicant.estimated_monthly_volume_band && (
          <span className="text-xs text-slate-300" aria-hidden="true">
            ·
          </span>
        )}
        {applicant.estimated_monthly_volume_band && (
          <span className="text-xs text-slate-400">
            {VOLUME_BAND_LABELS[applicant.estimated_monthly_volume_band]}
          </span>
        )}
        <span className="ml-auto text-xs text-slate-400">{formatDate(applicant.createdAt)}</span>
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
      <div className="shrink-0 px-8 pb-0 pt-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-3">
              <Building2
                className="h-6 w-6 shrink-0 text-slate-400"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <h2 className="truncate pb-1 text-3xl font-bold tracking-tight text-slate-900">
                {displayName}
              </h2>
            </div>
            <div className="mt-2 flex items-center text-sm text-slate-500">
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
          ) : (
            <Badge className="mt-1 shrink-0 border-amber-200 bg-amber-50 text-amber-700">
              Pending Review
            </Badge>
          )}
        </div>
      </div>

      {/* ── Scrollable content ── */}
      <div className="flex-1 overflow-y-auto px-8 pb-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div>
          <Section title="Identity" titleId="section-identity" divider={false}>
            <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              <DataField label="Legal Name" value={applicant.legal_name || applicant.name} />
              <DataField
                label="Entity Type"
                value={
                  applicant.entity_type
                    ? (ENTITY_TYPE_LABELS[applicant.entity_type] ?? applicant.entity_type)
                    : undefined
                }
              />
              <DataField
                label="Registered Postcode"
                value={applicant.registered_postcode}
                indicator={applicant.registered_postcode ? { type: 'success' } : null}
              />
              <DataField
                label="Charity Number"
                value={applicant.charity_number}
                indicator={applicant.charity_number ? { type: 'success' } : null}
              />
              <DataField
                label="Registered Nation"
                value={
                  applicant.registered_nation
                    ? (REGISTERED_NATION_LABELS[applicant.registered_nation] ??
                      applicant.registered_nation)
                    : undefined
                }
              />
              {applicant.website && <DataField label="Website" value={applicant.website} />}
            </div>
          </Section>

          <Section title="Responsible Person" titleId="section-contact">
            <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              <DataField label="Full Name" value={applicant.contact_full_name} />
              <DataField
                label="Role"
                value={
                  applicant.contact_role
                    ? (CONTACT_ROLE_LABELS[applicant.contact_role] ?? applicant.contact_role)
                    : undefined
                }
              />
              <DataField
                label="Work Email"
                value={applicant.contact_work_email}
                indicator={
                  emailWarning
                    ? {
                        type: 'warning',
                        tooltip: 'Domain does not match registered charity website.',
                      }
                    : null
                }
              />
              <DataField label="Phone" value={applicant.contact_phone} />
            </div>
          </Section>

          <Section title="Compliance & Risk" titleId="section-compliance">
            <div className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
              <DataField
                label="Gift Aid Registered"
                value={
                  applicant.gift_aid_registered
                    ? (GIFT_AID_LABELS[applicant.gift_aid_registered] ??
                      applicant.gift_aid_registered)
                    : undefined
                }
              />
              <DataField
                label="HMRC Reference"
                value={applicant.hmrc_charity_reference ?? undefined}
                indicator={applicant.hmrc_charity_reference ? { type: 'success' } : null}
              />
              <DataField
                label="Primary Setting"
                value={
                  applicant.primary_setting
                    ? (PRIMARY_SETTING_LABELS[applicant.primary_setting] ??
                      applicant.primary_setting)
                    : undefined
                }
              />
              <DataField
                label="Est. Monthly Volume"
                value={
                  applicant.estimated_monthly_volume_band
                    ? (VOLUME_BAND_LABELS[applicant.estimated_monthly_volume_band] ??
                      applicant.estimated_monthly_volume_band)
                    : undefined
                }
              />
            </div>
          </Section>
        </div>
      </div>

      {/* ── Footer: action bar (pending) or rejection reason (rejected) ── */}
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
              className="min-h-[36px] gap-2 border-slate-200 text-slate-600 hover:bg-slate-50 hover:text-slate-700"
              aria-label={`Request more information from ${displayName}`}
              aria-keyshortcuts="I"
            >
              <Info className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Request Info
            </Button>

            <Button
              variant="outline"
              onClick={onReject}
              className="min-h-[36px] gap-2 border-red-200 text-red-600 hover:border-red-300 hover:bg-red-50 hover:text-red-700"
              aria-label={`Reject ${displayName}`}
              aria-keyshortcuts="R"
            >
              <Ban className="h-4 w-4" strokeWidth={1.5} aria-hidden="true" />
              Reject
            </Button>

            <Button
              onClick={onApprove}
              className="min-h-[36px] gap-2 bg-emerald-800 text-white hover:bg-emerald-900 focus-visible:outline-emerald-900"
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

// ─── ApprovalsView ────────────────────────────────────────────────────────────

export function ApprovalsView({
  onNavigate,
  onLogout,
  userSession,
  hasPermission,
}: ApprovalsViewProps) {
  const [applicants, setApplicants] = useState<OrgApplicant[]>([]);
  const [rejectedApplicants, setRejectedApplicants] = useState<OrgApplicant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'detail'>('list');
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [requestInfoMessage, setRequestInfoMessage] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const { showToast } = useToast();

  const loadApplicants = useCallback(async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [pending, rejected] = await Promise.all([
        approvalsApi.fetchPendingApplicants(),
        approvalsApi.fetchRejectedApplicants(),
      ]);
      setApplicants(pending);
      setRejectedApplicants(rejected);
      setSelectedId((prev) => prev ?? pending[0]?.id ?? null);
    } catch {
      setLoadError('Failed to load the applicant queue. Please refresh the page.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  const selectedApplicant =
    [...applicants, ...rejectedApplicants].find((a) => a.id === selectedId) ?? null;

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

      if (pendingAction.type !== 'request_info') {
        setApplicants((prev) => {
          const next = prev.filter((a) => a.id !== pendingAction.orgId);
          if (selectedId === pendingAction.orgId) {
            setSelectedId(next[0]?.id ?? null);
          }
          return next;
        });
      }

      closeDialog();
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : 'Something went wrong. Please try again.';
      setActionError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const pendingCount = applicants.length;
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
              <Button variant="outline" onClick={loadApplicants} className="mt-2">
                Retry
              </Button>
            </div>
          )}

          {/* Empty */}
          {!isLoading &&
            !loadError &&
            applicants.length === 0 &&
            rejectedApplicants.length === 0 && (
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
          {!isLoading && !loadError && (applicants.length > 0 || rejectedApplicants.length > 0) && (
            <div className="flex h-full w-full overflow-hidden">
              {/* Queue list */}
              <aside
                aria-label="Pending applications"
                className={`shrink-0 flex-col border-r border-slate-200 bg-white md:flex md:w-80 ${
                  mobileView === 'list' ? 'flex w-full' : 'hidden'
                }`}
              >
                <div className="flex-1 overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                  {/* Pending Review section */}
                  {applicants.length > 0 && (
                    <>
                      <div className="sticky top-0 z-10 bg-white px-5 py-3">
                        <div className="flex items-center gap-2">
                          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                            Pending Review
                          </h2>
                          <span
                            className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700"
                            aria-label={`${pendingCount} pending`}
                          >
                            {pendingCount}
                          </span>
                        </div>
                      </div>
                      <div role="list" aria-label="Pending applications">
                        {applicants.map((applicant) => (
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

                  {/* Rejected section */}
                  {rejectedApplicants.length > 0 && (
                    <>
                      <div
                        className={`sticky top-0 z-10 bg-white px-5 py-3 ${applicants.length > 0 ? 'border-t border-slate-100' : ''}`}
                      >
                        <div className="flex items-center gap-2">
                          <h2 className="text-xs font-semibold uppercase tracking-widest text-slate-400">
                            Rejected
                          </h2>
                          <span
                            className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-600"
                            aria-label={`${rejectedApplicants.length} rejected`}
                          >
                            {rejectedApplicants.length}
                          </span>
                        </div>
                      </div>
                      <div role="list" aria-label="Rejected applications">
                        {rejectedApplicants.map((applicant) => (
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
