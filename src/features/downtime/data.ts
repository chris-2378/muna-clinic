import 'server-only';

/** PB PAPER CATCH-UP READS (Receptionist, Doctor, Admin). */
import { rpcRows } from '@/lib/supabase/rpc';

export interface DowntimeSession {
  id: string;
  started_at: string;
  ended_at: string;
  forms_used: number;
  entered: number;
  backlog: number;
  status: 'open' | 'closed';
  logged_by_name: string | null;
  created_at: string;
  closed_at: string | null;
}

export function listDowntimeSessions(): Promise<DowntimeSession[]> {
  return rpcRows<DowntimeSession>('downtime_list');
}
