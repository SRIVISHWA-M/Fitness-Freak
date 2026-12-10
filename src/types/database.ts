export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type SessionStatus = 'in_progress' | 'completed' | 'abandoned';

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          friend_id: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          full_name?: string | null;
          avatar_url?: string | null;
          friend_id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          full_name?: string | null;
          avatar_url?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      workout_plans: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          description: string | null;
          is_active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          description?: string | null;
          is_active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          name?: string;
          description?: string | null;
          is_active?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
      workout_days: {
        Row: {
          id: string;
          plan_id: string;
          user_id: string;
          weekday: number;
          title: string;
          workout_type: string;
          is_rest_day: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          plan_id: string;
          user_id?: string;
          weekday: number;
          title: string;
          workout_type: string;
          is_rest_day?: boolean;
          created_at?: string;
        };
        Update: {
          title?: string;
          workout_type?: string;
          is_rest_day?: boolean;
        };
        Relationships: [];
      };
      plan_exercises: {
        Row: {
          id: string;
          workout_day_id: string;
          user_id: string;
          exercise_name: string;
          instructions: string | null;
          category: 'strength' | 'bodyweight' | 'isometric';
          icon: string;
          per_side: boolean;
          sets: number;
          target_reps: number | null;
          target_duration_seconds: number | null;
          rest_seconds: number;
          position: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          workout_day_id: string;
          user_id?: string;
          exercise_name: string;
          instructions?: string | null;
          category?: 'strength' | 'bodyweight' | 'isometric';
          icon?: string;
          per_side?: boolean;
          sets: number;
          target_reps?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number;
          position?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          exercise_name?: string;
          instructions?: string | null;
          category?: 'strength' | 'bodyweight' | 'isometric';
          icon?: string;
          per_side?: boolean;
          sets?: number;
          target_reps?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number;
          position?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'plan_exercises_workout_day_id_fkey';
            columns: ['workout_day_id'];
            isOneToOne: false;
            referencedRelation: 'workout_days';
            referencedColumns: ['id'];
          },
        ];
      };
      workout_sessions: {
        Row: {
          id: string;
          user_id: string;
          plan_id: string | null;
          workout_day_id: string | null;
          client_session_id: string | null;
          plan_name_snapshot: string;
          day_name_snapshot: string;
          status: SessionStatus;
          started_at: string;
          completed_at: string | null;
          duration_seconds: number;
          total_rest_seconds: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          plan_id?: string | null;
          workout_day_id?: string | null;
          client_session_id?: string | null;
          plan_name_snapshot: string;
          day_name_snapshot: string;
          status: SessionStatus;
          started_at?: string;
          completed_at?: string | null;
          duration_seconds?: number;
          total_rest_seconds?: number;
          created_at?: string;
        };
        Update: {
          status?: SessionStatus;
          completed_at?: string | null;
          duration_seconds?: number;
          total_rest_seconds?: number;
        };
        Relationships: [];
      };
      session_exercises: {
        Row: {
          id: string;
          session_id: string;
          user_id: string;
          exercise_name_snapshot: string;
          category: 'strength' | 'bodyweight' | 'isometric';
          icon: string;
          per_side: boolean;
          target_sets: number;
          target_reps: number | null;
          target_duration_seconds: number | null;
          rest_seconds: number;
          position: number;
        };
        Insert: {
          id?: string;
          session_id: string;
          user_id?: string;
          exercise_name_snapshot: string;
          category?: 'strength' | 'bodyweight' | 'isometric';
          icon?: string;
          per_side?: boolean;
          target_sets: number;
          target_reps?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number;
          position?: number;
        };
        Update: {
          exercise_name_snapshot?: string;
          category?: 'strength' | 'bodyweight' | 'isometric';
          icon?: string;
          per_side?: boolean;
          target_sets?: number;
          target_reps?: number | null;
          target_duration_seconds?: number | null;
          rest_seconds?: number;
          position?: number;
        };
        Relationships: [];
      };
      set_logs: {
        Row: {
          id: string;
          session_exercise_id: string;
          session_id: string;
          user_id: string;
          set_number: number;
          target_reps: number | null;
          actual_reps: number | null;
          target_duration_seconds: number | null;
          actual_duration_seconds: number | null;
          is_completed: boolean;
          completed_at: string | null;
          rest_started_at: string | null;
          rest_ends_at: string | null;
          actual_rest_seconds: number;
        };
        Insert: {
          id?: string;
          session_exercise_id: string;
          session_id: string;
          user_id?: string;
          set_number: number;
          target_reps?: number | null;
          actual_reps?: number | null;
          target_duration_seconds?: number | null;
          actual_duration_seconds?: number | null;
          is_completed?: boolean;
          completed_at?: string | null;
          rest_started_at?: string | null;
          rest_ends_at?: string | null;
          actual_rest_seconds?: number;
        };
        Update: {
          actual_reps?: number | null;
          actual_duration_seconds?: number | null;
          is_completed?: boolean;
          completed_at?: string | null;
          rest_started_at?: string | null;
          rest_ends_at?: string | null;
          actual_rest_seconds?: number;
        };
        Relationships: [
          {
            foreignKeyName: 'set_logs_session_exercise_id_fkey';
            columns: ['session_exercise_id'];
            isOneToOne: false;
            referencedRelation: 'session_exercises';
            referencedColumns: ['id'];
          },
        ];
      };
      user_preferences: {
        Row: {
          id: string;
          user_id: string;
          default_rest_seconds: number;
          default_rest_strength: number;
          default_rest_bodyweight: number;
          default_rest_isometric: number;
          weekly_goal: number;
          sound_enabled: boolean;
          sound_type: 'single' | 'double' | 'digital' | 'voice';
          sound_volume: number;
          vibration_enabled: boolean;
          warning_enabled: boolean;
          warning_seconds: number;
          theme: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          default_rest_seconds?: number;
          default_rest_strength?: number;
          default_rest_bodyweight?: number;
          default_rest_isometric?: number;
          weekly_goal?: number;
          sound_enabled?: boolean;
          sound_type?: 'single' | 'double' | 'digital' | 'voice';
          sound_volume?: number;
          vibration_enabled?: boolean;
          warning_enabled?: boolean;
          warning_seconds?: number;
          theme?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          default_rest_seconds?: number;
          default_rest_strength?: number;
          default_rest_bodyweight?: number;
          default_rest_isometric?: number;
          weekly_goal?: number;
          sound_enabled?: boolean;
          sound_type?: 'single' | 'double' | 'digital' | 'voice';
          sound_volume?: number;
          vibration_enabled?: boolean;
          warning_enabled?: boolean;
          warning_seconds?: number;
          theme?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      user_onboarding: {
        Row: {
          id: string;
          user_id: string;
          completed: boolean;
          skipped: boolean;
          completed_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          completed?: boolean;
          skipped?: boolean;
          completed_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          completed?: boolean;
          skipped?: boolean;
          completed_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      friendships: {
        Row: {
          id: string;
          requester_id: string;
          addressee_id: string;
          status: 'pending' | 'accepted' | 'rejected';
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          requester_id?: string;
          addressee_id: string;
          status?: 'pending' | 'accepted' | 'rejected';
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'pending' | 'accepted' | 'rejected';
          updated_at?: string;
        };
        Relationships: [];
      };
      challenges: {
        Row: {
          id: string;
          creator_id: string;
          title: string;
          description: string | null;
          challenge_type:
            | 'pushups'
            | 'squats'
            | 'plank'
            | 'consistency'
            | 'custom_exercise'
            | 'custom_duration';
          custom_exercise_name: string | null;
          target_value: number;
          start_date: string;
          end_date: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          creator_id?: string;
          title: string;
          description?: string | null;
          challenge_type:
            | 'pushups'
            | 'squats'
            | 'plank'
            | 'consistency'
            | 'custom_exercise'
            | 'custom_duration';
          custom_exercise_name?: string | null;
          target_value: number;
          start_date: string;
          end_date: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          title?: string;
          description?: string | null;
          target_value?: number;
          end_date?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      challenge_participants: {
        Row: {
          id: string;
          challenge_id: string;
          user_id: string;
          invited_by: string | null;
          status: 'invited' | 'accepted' | 'rejected';
          current_progress: number;
          is_completed: boolean;
          completed_at: string | null;
          joined_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          challenge_id: string;
          user_id: string;
          invited_by?: string | null;
          status?: 'invited' | 'accepted' | 'rejected';
          current_progress?: number;
          is_completed?: boolean;
          completed_at?: string | null;
          joined_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          status?: 'invited' | 'accepted' | 'rejected';
          joined_at?: string | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      challenge_progress: {
        Row: {
          id: string;
          challenge_id: string;
          participant_id: string;
          user_id: string;
          workout_session_id: string;
          delta_value: number;
          recorded_at: string;
        };
        Insert: {
          id?: string;
          challenge_id: string;
          participant_id: string;
          user_id?: string;
          workout_session_id: string;
          delta_value: number;
          recorded_at?: string;
        };
        Update: {
          delta_value?: number;
        };
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
    Functions: {
      start_workout_session: {
        Args: { p_workout_day_id: string; p_client_session_id?: string | null };
        Returns: string;
      };
      complete_set_log: {
        Args: {
          p_set_log_id: string;
          p_actual_reps?: number | null;
          p_actual_duration_seconds?: number | null;
          p_rest_started_at?: string;
          p_rest_ends_at?: string | null;
        };
        Returns: Database['public']['Tables']['set_logs']['Row'];
      };
      search_user_by_friend_id: {
        Args: { p_friend_id: string };
        Returns: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          friend_id: string;
        }[];
      };
      get_social_profiles: {
        Args: { p_user_ids: string[] };
        Returns: {
          id: string;
          full_name: string | null;
          avatar_url: string | null;
          friend_id: string;
        }[];
      };
      record_challenge_progress_from_session: {
        Args: { p_session_id: string };
        Returns: number;
      };
    };
  };
}