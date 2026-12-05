import type { Json } from './json';

export interface Database {
  public: {
    Tables: {
      lifeos_workspace: {
        Row: { user_id: string; data: Json; updated_at: string; revision: number };
        Insert: { user_id: string; data?: Json; updated_at?: string; revision?: number };
        Update: { data?: Json; updated_at?: string; revision?: number };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      save_lifeos_workspace: {
        Args: { p_data: Json; p_expected_revision: number };
        Returns: Array<{ saved: boolean; new_revision: number | null }>;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
}
