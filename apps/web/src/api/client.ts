import type {
  AiRunRecord,
  DemoPolicy,
  ExecutionMode,
  FixturePacket,
  IntakeRequest,
  LogCorrectionRequest,
  LoginRequest,
  LoginResponse,
  PromptVersion,
  RerunAiRequest,
  ReviewerCorrection,
  ServiceCategoryConfig,
  SessionUser,
  UpdateVendorFieldsRequest,
  VendorDetail,
  VendorSummary,
  VerifyCredentialRequest,
} from '@newco/shared';

export class ApiClientError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

export interface DemoAccountOption {
  id: string;
  email: string;
  password: string;
  name: string;
  role: 'vendor' | 'staff';
  vendorId: string | null;
  label: string;
}

export interface MetaResponse {
  asOfDate: string;
  policy: DemoPolicy;
  categories: ServiceCategoryConfig[];
  ai: {
    executionMode: ExecutionMode;
    modelName: string;
    prompts: Array<{
      version: PromptVersion;
      title: string;
      changelog: string;
    }>;
  };
}

export interface IntakeResponse {
  vendor: VendorDetail;
  aiRun: AiRunRecord | null;
  aiFallback: boolean;
  fallbackReason: string | null;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  const body = await res.json().catch(() => null);

  if (!res.ok) {
    const err = body?.error;
    throw new ApiClientError(
      res.status,
      err?.code ?? 'HTTP_ERROR',
      err?.message ?? `Request failed (${res.status})`,
      err?.details,
    );
  }

  return body as T;
}

export const api = {
  getMeta(): Promise<MetaResponse> {
    return request<MetaResponse>('/api/meta');
  },

  getDemoAccounts(): Promise<{ accounts: DemoAccountOption[] }> {
    return request<{ accounts: DemoAccountOption[] }>('/api/auth/demo-accounts');
  },

  login(payload: LoginRequest): Promise<LoginResponse> {
    return request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  logout(): Promise<{ ok: boolean }> {
    return request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' });
  },

  getMe(): Promise<{ user: SessionUser }> {
    return request<{ user: SessionUser }>('/api/auth/me');
  },

  getFixturePackets(): Promise<{ packets: FixturePacket[] }> {
    return request<{ packets: FixturePacket[] }>('/api/fixtures/packets');
  },

  listVendors(): Promise<{ vendors: VendorSummary[] }> {
    return request<{ vendors: VendorSummary[] }>('/api/vendors');
  },

  listApprovedVendors(): Promise<{ vendors: VendorDetail[] }> {
    return request<{ vendors: VendorDetail[] }>('/api/vendors/approved');
  },

  getVendor(id: string): Promise<{ vendor: VendorDetail }> {
    return request<{ vendor: VendorDetail }>(`/api/vendors/${encodeURIComponent(id)}`);
  },

  submitIntake(payload: IntakeRequest): Promise<IntakeResponse> {
    return request<IntakeResponse>('/api/vendors/intake', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateVendor(
    id: string,
    payload: UpdateVendorFieldsRequest,
  ): Promise<{ vendor: VendorDetail }> {
    return request<{ vendor: VendorDetail }>(`/api/vendors/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  verifyCredential(
    vendorId: string,
    credentialId: string,
    payload: VerifyCredentialRequest,
  ): Promise<{ vendor: VendorDetail }> {
    return request<{ vendor: VendorDetail }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/credentials/${encodeURIComponent(credentialId)}/verify`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  approveVendor(vendorId: string): Promise<{ vendor: VendorDetail }> {
    return request<{ vendor: VendorDetail }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/approve`,
      { method: 'POST' },
    );
  },

  rejectVendor(vendorId: string): Promise<{ vendor: VendorDetail }> {
    return request<{ vendor: VendorDetail }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/reject`,
      { method: 'POST' },
    );
  },

  logCorrection(
    vendorId: string,
    payload: LogCorrectionRequest,
  ): Promise<{ correction: ReviewerCorrection }> {
    return request<{ correction: ReviewerCorrection }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/corrections`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  rerunAi(
    vendorId: string,
    payload: RerunAiRequest,
  ): Promise<{ vendor: VendorDetail; aiRun: AiRunRecord; aiFallback: boolean }> {
    return request<{ vendor: VendorDetail; aiRun: AiRunRecord; aiFallback: boolean }>(
      `/api/vendors/${encodeURIComponent(vendorId)}/ai-rerun`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },
};
