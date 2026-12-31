import { useMemo } from 'react';
import { useAuth } from './useAuth';
import { chatAvailable } from '../utils/supportChat';

// What the organization's plan includes, as set in the admin panel (Plans &
// pricing, or the organization's custom limits). Features that are off are
// hidden in the app; only Plan and billing shows what other plans offer.
// The server enforces the same limits (middleware/orgLimits.js).
export function usePlan() {
  const { user } = useAuth();
  const limits = user?.orgLimits;
  const plan = user?.orgPlan;
  const chat = user?.orgSupport?.chat;
  return useMemo(() => ({
    // key: hasIntegrations, hasActivityLogs, hasVersionHistory, hasDeadlines, hasTaskWorkflow
    has: (key) => !!limits?.[key],
    // Review links: every plan but Free (server: checkShareLinksAllowed)
    canShare: !!plan && plan !== 'free',
    canChat: !!chat && chatAvailable,
    // Room for one more workspace (`count` = the organization's workspaces)
    canAddWorkspace: (count) => limits?.maxWorkspaces == null || count < limits.maxWorkspaces,
  }), [limits, plan, chat]);
}
