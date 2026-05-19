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
  User,
  Mail,
  Phone,
  MapPin,
  Hash,
  CalendarDays,
  Globe,
  ChevronRight,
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
  '0_500': '£0 – £500',
  '500_2k': '£500 – £2k',
  '2k_10k': '£2k – £10k',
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

function DetailField({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
  label: string;
  value: string | undefined | null;
}) {
  return (
    <div className="flex items-start gap-3">
      <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gray-100">
        <Icon className="h-3.5 w-3.5 text-gray-500" strokeWidth={1.5} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-400">{label}</p>
        <p className="mt-0.5 truncate text-sm text-gray-800">{value || '—'}</p>
      </div>
    </div>
  );
}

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

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-xl border px-4 py-3.5 text-left transition-all ${
        isSelected
          ? 'border-emerald-300 bg-emerald-50 shadow-sm'
          : 'border-gray-200 bg-white hover:border-gray-300 hover:bg-gray-50'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-gray-900">{displayName}</p>
          {applicant.charity_number && (
            <p className="mt-0.5 text-xs text-gray-500">{applicant.charity_number}</p>
          )}
        </div>
        <ChevronRight
          className={`mt-0.5 h-4 w-4 shrink-0 transition-colors ${isSelected ? 'text-emerald-600' : 'text-gray-300'}`}
          strokeWidth={1.5}
        />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {entityLabel && (
          <span className="rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
            {entityLabel}
          </span>
        )}
        <span className="text-xs text-gray-400">{formatDate(applicant.createdAt)}</span>
      </div>
    </button>
  );
}

function ApplicantDetailPanel({
  applicant,
  onApprove,
  onReject,
  onRequestInfo,
}: {
  applicant: OrgApplicant;
  onApprove: () => void;
  onReject: () => void;
  onRequestInfo: () => void;
}) {
  const displayName = applicant.legal_name || applicant.name || 'Unnamed Organisation';

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Panel header */}
      <div className="shrink-0 border-b border-gray-200 bg-white px-6 py-5">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 shrink-0 text-gray-400" strokeWidth={1.5} />
              <h2 className="truncate text-lg font-semibold text-gray-900">{displayName}</h2>
            </div>
            <p className="mt-1 text-sm text-gray-500">
              Submitted {formatDate(applicant.createdAt)}
            </p>
          </div>
          <Badge className="shrink-0 border-amber-200 bg-amber-50 text-amber-700">
            Pending Review
          </Badge>
        </div>
      </div>

      {/* Scrollable detail body */}
      <div className="flex-1 overflow-y-auto px-6 py-5">
        <div className="space-y-6">
          {/* Organisation details */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Organisation
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailField
                icon={Building2}
                label="Legal Name"
                value={applicant.legal_name || applicant.name}
              />
              <DetailField icon={Hash} label="Charity Number" value={applicant.charity_number} />
              <DetailField
                icon={MapPin}
                label="Registered Nation"
                value={
                  applicant.registered_nation
                    ? (REGISTERED_NATION_LABELS[applicant.registered_nation] ??
                      applicant.registered_nation)
                    : undefined
                }
              />
              <DetailField
                icon={MapPin}
                label="Registered Postcode"
                value={applicant.registered_postcode}
              />
              <DetailField
                icon={Building2}
                label="Entity Type"
                value={
                  applicant.entity_type
                    ? (ENTITY_TYPE_LABELS[applicant.entity_type] ?? applicant.entity_type)
                    : undefined
                }
              />
              <DetailField
                icon={Globe}
                label="Currency"
                value={applicant.currency?.toUpperCase()}
              />
              {applicant.website && (
                <DetailField icon={Globe} label="Website" value={applicant.website} />
              )}
            </div>
          </section>

          {/* Contact details */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Contact
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailField icon={User} label="Full Name" value={applicant.contact_full_name} />
              <DetailField
                icon={User}
                label="Role"
                value={
                  applicant.contact_role
                    ? (CONTACT_ROLE_LABELS[applicant.contact_role] ?? applicant.contact_role)
                    : undefined
                }
              />
              <DetailField icon={Mail} label="Work Email" value={applicant.contact_work_email} />
              <DetailField icon={Phone} label="Phone" value={applicant.contact_phone} />
            </div>
          </section>

          {/* Fundraising profile */}
          <section>
            <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-gray-400">
              Fundraising Profile
            </h3>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <DetailField
                icon={CheckCircle2}
                label="Gift Aid Registered"
                value={
                  applicant.gift_aid_registered
                    ? (GIFT_AID_LABELS[applicant.gift_aid_registered] ??
                      applicant.gift_aid_registered)
                    : undefined
                }
              />
              {applicant.gift_aid_registered === 'yes' && applicant.hmrc_charity_reference && (
                <DetailField
                  icon={Hash}
                  label="HMRC Reference"
                  value={applicant.hmrc_charity_reference}
                />
              )}
              <DetailField
                icon={Building2}
                label="Primary Setting"
                value={
                  applicant.primary_setting
                    ? (PRIMARY_SETTING_LABELS[applicant.primary_setting] ??
                      applicant.primary_setting)
                    : undefined
                }
              />
              <DetailField
                icon={CalendarDays}
                label="Est. Monthly Volume"
                value={
                  applicant.estimated_monthly_volume_band
                    ? (VOLUME_BAND_LABELS[applicant.estimated_monthly_volume_band] ??
                      applicant.estimated_monthly_volume_band)
                    : undefined
                }
              />
            </div>
          </section>
        </div>
      </div>

      {/* Sticky action footer */}
      <div className="shrink-0 border-t border-gray-200 bg-white px-6 py-4">
        <div className="flex flex-wrap items-center gap-3">
          <Button onClick={onApprove} className="bg-emerald-600 text-white hover:bg-emerald-700">
            <CheckCircle2 className="mr-2 h-4 w-4" strokeWidth={1.5} />
            Approve
          </Button>
          <Button
            onClick={onReject}
            variant="outline"
            className="border-red-200 text-red-700 hover:bg-red-50 hover:border-red-300"
          >
            <XCircle className="mr-2 h-4 w-4" strokeWidth={1.5} />
            Reject
          </Button>
          <Button
            onClick={onRequestInfo}
            variant="outline"
            className="border-amber-200 text-amber-700 hover:bg-amber-50 hover:border-amber-300"
          >
            <MessageSquare className="mr-2 h-4 w-4" strokeWidth={1.5} />
            Request Info
          </Button>
        </div>
      </div>
    </div>
  );
}

export function ApprovalsView({
  onNavigate,
  onLogout,
  userSession,
  hasPermission,
}: ApprovalsViewProps) {
  const [applicants, setApplicants] = useState<OrgApplicant[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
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
      const data = await approvalsApi.fetchPendingApplicants();
      setApplicants(data);
      // Auto-select first item if nothing is selected
      setSelectedId((prev) => prev ?? data[0]?.id ?? null);
    } catch {
      setLoadError('Failed to load the applicant queue. Please refresh the page.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadApplicants();
  }, [loadApplicants]);

  const selectedApplicant = applicants.find((a) => a.id === selectedId) ?? null;

  const openApprove = () => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'approve',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  };

  const openReject = () => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'reject',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  };

  const openRequestInfo = () => {
    if (!selectedApplicant) return;
    setPendingAction({
      type: 'request_info',
      orgId: selectedApplicant.id,
      orgName: selectedApplicant.legal_name || selectedApplicant.name || 'this organisation',
    });
  };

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

      // Remove from queue unless it was a request_info (state unchanged)
      if (pendingAction.type !== 'request_info') {
        setApplicants((prev) => {
          const next = prev.filter((a) => a.id !== pendingAction.orgId);
          // Move selection to next available item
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
    >
      {/* Loading state */}
      {isLoading && (
        <div className="flex h-full items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-gray-400" strokeWidth={1.5} />
        </div>
      )}

      {/* Error state */}
      {!isLoading && loadError && (
        <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center">
          <AlertCircle className="h-10 w-10 text-red-400" strokeWidth={1.5} />
          <p className="text-sm text-gray-600">{loadError}</p>
          <Button variant="outline" onClick={loadApplicants} className="mt-2">
            Retry
          </Button>
        </div>
      )}

      {/* Empty state */}
      {!isLoading && !loadError && applicants.length === 0 && (
        <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
          <ClipboardCheck className="h-12 w-12 text-gray-300" strokeWidth={1.5} />
          <h2 className="text-lg font-semibold text-gray-700">No applications pending</h2>
          <p className="max-w-xs text-sm text-gray-400">
            New organisation applications will appear here for review.
          </p>
        </div>
      )}

      {/* Main two-panel layout */}
      {!isLoading && !loadError && applicants.length > 0 && (
        <div className="flex h-full overflow-hidden">
          {/* Queue list */}
          <aside className="flex w-80 shrink-0 flex-col border-r border-gray-200 bg-gray-50">
            <div className="shrink-0 border-b border-gray-200 px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-gray-700">Pending Review</span>
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">
                  {pendingCount}
                </span>
              </div>
            </div>
            <div className="flex-1 space-y-2 overflow-y-auto p-3">
              {applicants.map((applicant) => (
                <ApplicantCard
                  key={applicant.id}
                  applicant={applicant}
                  isSelected={applicant.id === selectedId}
                  onClick={() => setSelectedId(applicant.id)}
                />
              ))}
            </div>
          </aside>

          {/* Detail panel */}
          <main className="flex-1 overflow-hidden bg-white">
            {selectedApplicant ? (
              <ApplicantDetailPanel
                applicant={selectedApplicant}
                onApprove={openApprove}
                onReject={openReject}
                onRequestInfo={openRequestInfo}
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-gray-400">
                Select an application to review
              </div>
            )}
          </main>
        </div>
      )}

      {/* Approve dialog */}
      <Dialog open={pendingAction?.type === 'approve'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" strokeWidth={1.5} />
              Approve Application
            </DialogTitle>
            <DialogDescription>
              Approve <strong>{pendingAction?.orgName}</strong>? This will transition their status
              to <strong>approved — KYC pending</strong> and notify the organisation.
            </DialogDescription>
          </DialogHeader>
          {actionError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting}
              className="bg-emerald-600 hover:bg-emerald-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Approving…
                </>
              ) : (
                'Approve'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject dialog */}
      <Dialog open={pendingAction?.type === 'reject'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <XCircle className="h-5 w-5 text-red-600" strokeWidth={1.5} />
              Reject Application
            </DialogTitle>
            <DialogDescription>
              Reject <strong>{pendingAction?.orgName}</strong>. A reason is required and will be
              stored in the audit log.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700" htmlFor="reject-reason">
              Rejection reason <span className="text-red-500">*</span>
            </label>
            <Textarea
              id="reject-reason"
              placeholder="Explain why this application is being rejected…"
              value={rejectReason}
              onChange={(e) => {
                setRejectReason(e.target.value);
                if (actionError) setActionError(null);
              }}
              rows={4}
              disabled={isSubmitting}
              className="resize-none"
            />
          </div>
          {actionError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting || !rejectReason.trim()}
              className="bg-red-600 hover:bg-red-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Rejecting…
                </>
              ) : (
                'Reject'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Request info dialog */}
      <Dialog open={pendingAction?.type === 'request_info'} onOpenChange={closeDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-amber-600" strokeWidth={1.5} />
              Request Additional Information
            </DialogTitle>
            <DialogDescription>
              Send a message to <strong>{pendingAction?.orgName}</strong> requesting more
              information. Their application will remain in pending review.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-700" htmlFor="request-info-message">
              Message <span className="text-red-500">*</span>
            </label>
            <Textarea
              id="request-info-message"
              placeholder="Describe what additional information is needed…"
              value={requestInfoMessage}
              onChange={(e) => {
                setRequestInfoMessage(e.target.value);
                if (actionError) setActionError(null);
              }}
              rows={4}
              disabled={isSubmitting}
              className="resize-none"
            />
          </div>
          {actionError && (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{actionError}</p>
          )}
          <DialogFooter className="gap-2 sm:gap-2">
            <Button variant="outline" onClick={closeDialog} disabled={isSubmitting}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmAction}
              disabled={isSubmitting || !requestInfoMessage.trim()}
              className="bg-amber-600 hover:bg-amber-700"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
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
