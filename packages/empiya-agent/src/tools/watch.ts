import { SafetyError, type SafetyGate } from '../safety/gate.ts';
import type { ToolResult } from './readTools.ts';

export async function diagnoseSettlements(context: {
  safety: SafetyGate;
  agentSecret: string | undefined;
  remoteWatch?: () => Promise<unknown>;
}): Promise<ToolResult> {
  try {
    context.safety.authorize({
      secret: context.agentSecret,
      scope: 'status',
      tool: 'diagnose_settlements',
    });
  } catch (error) {
    if (error instanceof SafetyError) {
      return { ok: false, code: error.code, error: error.message };
    }
    return { ok: false, code: 'invalid', error: error instanceof Error ? error.message : 'Tool failed.' };
  }

  if (!context.remoteWatch) {
    return {
      ok: false,
      code: 'invalid',
      error: 'Settlement diagnosis needs EMPIYA_API_BASE_URL and EMPIYA_AGENT_SERVICE_TOKEN. This tool does not call the operator.',
    };
  }

  try {
    return { ok: true, data: await context.remoteWatch() };
  } catch (error) {
    return { ok: false, code: 'invalid', error: error instanceof Error ? error.message : 'Tool failed.' };
  }
}
