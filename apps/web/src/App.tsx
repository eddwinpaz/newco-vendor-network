import { useCallback, useEffect, useState } from 'react';
import type {
  FixturePacket,
  PromptVersion,
  SessionUser,
  UpdateVendorFieldsRequest,
  VendorDetail,
  VendorSummary,
  VerificationStatus,
} from '@newco/shared';
import {
  api,
  ApiClientError,
  type DemoAccountOption,
  type IntakeResponse,
  type MetaResponse,
} from './api/client.js';
import { ToastRegion, type ToastMessage } from './components/ToastRegion.js';
import { LoginView } from './features/auth/LoginView.js';
import { ApprovedVendorsPage } from './features/directory/ApprovedVendorsPage.js';
import { IntakePage } from './features/intake/IntakePage.js';
import { AppShell, type ActiveTab } from './features/layout/AppShell.js';
import { ReviewQueuePage } from './features/review/ReviewQueuePage.js';
import { VendorReviewDesk } from './features/review/VendorReviewDesk.js';

export function App() {
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [demoAccounts, setDemoAccounts] = useState<DemoAccountOption[]>([]);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [fixturePackets, setFixturePackets] = useState<FixturePacket[]>([]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('queue');
  const [vendors, setVendors] = useState<VendorSummary[]>([]);
  const [approvedVendors, setApprovedVendors] = useState<VendorDetail[]>([]);
  const [selectedVendor, setSelectedVendor] = useState<VendorDetail | null>(null);
  const [loadingList, setLoadingList] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (tone: ToastMessage['tone'], title: string, detail?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, tone, title, detail }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5000);
    },
    [],
  );

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const refreshWorkspaceData = useCallback(async (currentUser: SessionUser) => {
    setLoadingList(true);
    try {
      const [vendorRes, fixtureRes] = await Promise.all([
        api.listVendors(),
        api.getFixturePackets(),
      ]);
      setVendors(vendorRes.vendors);
      setFixturePackets(fixtureRes.packets);

      if (currentUser.role === 'staff') {
        const approvedRes = await api.listApprovedVendors();
        setApprovedVendors(approvedRes.vendors);
      } else {
        setApprovedVendors([]);
      }
    } catch (err) {
      pushToast(
        'error',
        'Could not load vendor records',
        err instanceof Error ? err.message : undefined,
      );
    } finally {
      setLoadingList(false);
    }
  }, [pushToast]);

  useEffect(() => {
    async function init() {
      try {
        const [metaRes, acctRes] = await Promise.all([
          api.getMeta(),
          api.getDemoAccounts(),
        ]);
        setMeta(metaRes);
        setDemoAccounts(acctRes.accounts);

        try {
          const meRes = await api.getMe();
          setUser(meRes.user);
          await refreshWorkspaceData(meRes.user);
        } catch {
          // Not authenticated yet
        }
      } catch (err) {
        setBootError(
          err instanceof Error
            ? `Could not reach NewCo API (${err.message}). Verify the backend server is running on port 3001.`
            : 'Could not reach NewCo API. Verify the backend server is running.',
        );
      } finally {
        setBooting(false);
      }
    }
    void init();
  }, [refreshWorkspaceData]);

  async function handleLogin(email: string, password: string) {
    const res = await api.login({ email, password });
    setUser(res.user);
    setSelectedVendor(null);
    setActiveTab('queue');
    await refreshWorkspaceData(res.user);
    pushToast('success', `Signed in as ${res.user.name}`);
  }

  async function handleLogout() {
    await api.logout();
    setUser(null);
    setSelectedVendor(null);
    setVendors([]);
    setApprovedVendors([]);
    setFixturePackets([]);
    setActiveTab('queue');
    pushToast('info', 'Signed out of demo session');
  }

  async function handleSelectVendor(vendorId: string) {
    try {
      const res = await api.getVendor(vendorId);
      setSelectedVendor(res.vendor);
      setActiveTab('detail');
    } catch (err) {
      pushToast(
        'error',
        'Unable to open vendor record',
        err instanceof Error ? err.message : undefined,
      );
    }
  }

  async function handleSubmitIntake(payload: {
    vendorId?: string;
    packetId?: string;
    sourceType: string;
    rawText: string;
    promptVersion: PromptVersion;
    simulateAiFailure: boolean;
    manualOnly: boolean;
  }): Promise<IntakeResponse> {
    const res = await api.submitIntake(payload);
    setSelectedVendor(res.vendor);
    setActiveTab('detail');
    if (user) {
      await refreshWorkspaceData(user);
    }

    if (res.aiFallback) {
      pushToast(
        'error',
        'AI extraction unavailable — manual fallback active',
        'Raw packet saved safely. Complete or edit fields manually.',
      );
    } else if (res.aiRun) {
      const modeLabel =
        res.aiRun.executionMode === 'live_model' ? 'Live Gemini' : 'Simulated Fixture';
      pushToast(
        'success',
        `AI draft prepared (${modeLabel} · ${res.aiRun.promptVersion})`,
        `${res.aiRun.toolCalls.length} tool call(s) recorded. Staff verification required before approval.`,
      );
    } else {
      pushToast(
        'info',
        'Raw packet saved for manual entry',
        'Complete fields on the right and click Save Changes.',
      );
    }
    return res;
  }

  async function handleSaveFields(payload: UpdateVendorFieldsRequest) {
    if (!selectedVendor || !user) return;
    const res = await api.updateVendor(selectedVendor.id, payload);
    setSelectedVendor(res.vendor);
    await refreshWorkspaceData(user);
    pushToast('success', 'Canonical vendor fields saved to SQLite');
  }

  async function handleVerifyCredential(
    credentialId: string,
    verificationStatus: VerificationStatus,
    verificationNote: string | null,
  ) {
    if (!selectedVendor || !user) return;
    const res = await api.verifyCredential(selectedVendor.id, credentialId, {
      verificationStatus,
      verificationNote,
    });
    setSelectedVendor(res.vendor);
    await refreshWorkspaceData(user);
    pushToast(
      'success',
      `Credential marked ${verificationStatus}`,
      `Recorded by ${user.name}.`,
    );
  }

  async function handleApprove() {
    if (!selectedVendor || !user) return;
    try {
      const res = await api.approveVendor(selectedVendor.id);
      setSelectedVendor(res.vendor);
      await refreshWorkspaceData(user);
      pushToast(
        'success',
        `${res.vendor.companyName ?? res.vendor.id} approved`,
        'Published to the Approved Harbor Island Vendors directory.',
      );
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 422) {
        const blockers = (err.details as { blockers?: string[] } | undefined)?.blockers;
        const detail = blockers?.join(' • ') ?? err.message;
        pushToast('error', 'Approval blocked by policy', detail);
        throw new Error(detail);
      }
      throw err;
    }
  }

  async function handleReject() {
    if (!selectedVendor || !user) return;
    const res = await api.rejectVendor(selectedVendor.id);
    setSelectedVendor(res.vendor);
    await refreshWorkspaceData(user);
    pushToast('info', `${res.vendor.companyName ?? res.vendor.id} marked rejected`);
  }

  async function handleLogCorrection(payload: {
    aiRunId: string | null;
    fieldPath: string;
    originalSuggestion: unknown;
    correctedValue: unknown;
    sourceQuote: string;
    reason: string;
  }) {
    if (!selectedVendor || !user) return;
    await api.logCorrection(selectedVendor.id, payload);
    const refreshed = await api.getVendor(selectedVendor.id);
    setSelectedVendor(refreshed.vendor);
    pushToast(
      'success',
      'Reviewer correction logged',
      `Saved audit record for ${payload.fieldPath}.`,
    );
  }

  async function handleRerunAi(version: 'v1' | 'v2', applyToDraft: boolean) {
    if (!selectedVendor || !user) return;
    const res = await api.rerunAi(selectedVendor.id, {
      promptVersion: version,
      applyToDraft,
      simulateAiFailure: false,
    });
    setSelectedVendor(res.vendor);
    await refreshWorkspaceData(user);
    pushToast(
      res.aiFallback ? 'error' : 'success',
      res.aiFallback
        ? `Prompt ${version} re-run failed`
        : `Prompt ${version} completed${applyToDraft ? ' and applied to draft' : ''}`,
    );
  }

  if (booting) {
    return (
      <div className="linen-surface flex min-h-screen items-center justify-center text-sm text-[#506274]">
        Initializing NewCo Vendor Network...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView
          meta={meta}
          demoAccounts={demoAccounts}
          bootError={bootError}
          onLogin={handleLogin}
        />
        <ToastRegion toasts={toasts} onDismiss={dismissToast} />
      </>
    );
  }

  return (
    <>
      <AppShell
        user={user}
        meta={meta}
        activeTab={activeTab}
        queueCount={vendors.length}
        approvedCount={approvedVendors.length}
        onNavigate={(tab) => {
          setActiveTab(tab);
          if (tab !== 'intake') setSelectedVendor(null);
        }}
        onLogout={handleLogout}
      >
        {activeTab === 'intake' && (
          <IntakePage
            user={user}
            meta={meta}
            fixturePackets={fixturePackets}
            onSubmitIntake={handleSubmitIntake}
          />
        )}

        {activeTab === 'queue' && (
          <ReviewQueuePage
            user={user}
            vendors={vendors}
            loading={loadingList}
            onSelectVendor={(id) => void handleSelectVendor(id)}
            onGoToIntake={() => setActiveTab('intake')}
          />
        )}

        {activeTab === 'approved' && user.role === 'staff' && (
          <ApprovedVendorsPage
            vendors={approvedVendors}
            loading={loadingList}
            onSelectVendor={(id) => void handleSelectVendor(id)}
          />
        )}

        {activeTab === 'detail' && selectedVendor && (
          <VendorReviewDesk
            user={user}
            meta={meta}
            vendor={selectedVendor}
            onBack={() => {
              setSelectedVendor(null);
              setActiveTab('queue');
            }}
            onSaveFields={handleSaveFields}
            onVerifyCredential={handleVerifyCredential}
            onApprove={handleApprove}
            onReject={handleReject}
            onLogCorrection={handleLogCorrection}
            onRerunAi={handleRerunAi}
          />
        )}
      </AppShell>
      <ToastRegion toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}

export default App;
