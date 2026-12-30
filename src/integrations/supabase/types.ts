export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      account_deletions: {
        Row: {
          deleted_at: string
          email: string | null
          name: string | null
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          deleted_at?: string
          email?: string | null
          name?: string | null
          source?: string
          user_id: string
        }
        Update: {
          deleted_at?: string
          email?: string | null
          name?: string | null
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      android_waitlist: {
        Row: {
          created_at: string
          email: string
          source: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          source?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          source?: string | null
        }
        Relationships: []
      }
      announcement_hook_tickets: {
        Row: {
          expires_at: string
          token: string
        }
        ComputedFields: never
        Insert: {
          expires_at?: string
          token?: string
        }
        Update: {
          expires_at?: string
          token?: string
        }
        Relationships: []
      }
      announcement_sends: {
        Row: {
          announcement: string
          created_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announcement: string
          created_at?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          announcement?: string
          created_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      app_events: {
        Row: {
          app_version: string | null
          event: string
          id: string
          occurred_at: string
          platform: string
          properties: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_version?: string | null
          event: string
          id?: string
          occurred_at?: string
          platform?: string
          properties?: Json | null
          user_id: string
        }
        Update: {
          app_version?: string | null
          event?: string
          id?: string
          occurred_at?: string
          platform?: string
          properties?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      app_flags: {
        Row: {
          enabled: boolean
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          enabled?: boolean
          key: string
          updated_at?: string
        }
        Update: {
          enabled?: boolean
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      app_store_daily: {
        Row: {
          fetched_at: string
          report_date: string
          units: number
          updates: number
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          report_date: string
          units?: number
          updates?: number
        }
        Update: {
          fetched_at?: string
          report_date?: string
          units?: number
          updates?: number
        }
        Relationships: []
      }
      blocked_terms: {
        Row: {
          category: string
          created_at: string
          term: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          term: string
        }
        Update: {
          category?: string
          created_at?: string
          term?: string
        }
        Relationships: []
      }
      check_in_saves: {
        Row: {
          check_in_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_in_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          check_in_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_in_saves_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: false
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
        ]
      }
      check_ins: {
        Row: {
          activity: string | null
          attempt_id: string | null
          checkin_date: string
          created_at: string
          group_id: string | null
          health_workout: Json | null
          id: string
          meal_id: string | null
          mood: string | null
          note: string | null
          photo_url: string | null
          share_with_followers: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activity?: string | null
          attempt_id?: string | null
          checkin_date?: string
          created_at?: string
          group_id?: string | null
          health_workout?: Json | null
          id?: string
          meal_id?: string | null
          mood?: string | null
          note?: string | null
          photo_url?: string | null
          share_with_followers?: boolean
          user_id: string
        }
        Update: {
          activity?: string | null
          attempt_id?: string | null
          checkin_date?: string
          created_at?: string
          group_id?: string | null
          health_workout?: Json | null
          id?: string
          meal_id?: string | null
          mood?: string | null
          note?: string | null
          photo_url?: string | null
          share_with_followers?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      content_reports: {
        Row: {
          created_at: string
          details: string | null
          group_id: string | null
          id: string
          reason: string
          reported_user_id: string
          reporter_id: string
          reviewed_at: string | null
          status: string
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          details?: string | null
          group_id?: string | null
          id?: string
          reason: string
          reported_user_id: string
          reporter_id: string
          reviewed_at?: string | null
          status?: string
          target_id?: string | null
          target_type: string
        }
        Update: {
          created_at?: string
          details?: string | null
          group_id?: string | null
          id?: string
          reason?: string
          reported_user_id?: string
          reporter_id?: string
          reviewed_at?: string | null
          status?: string
          target_id?: string | null
          target_type?: string
        }
        Relationships: []
      }
      crew_join_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          goal_prompt_seen_at: string | null
          group_id: string
          id: string
          requester_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          goal_prompt_seen_at?: string | null
          group_id: string
          id?: string
          requester_id: string
          status?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          goal_prompt_seen_at?: string | null
          group_id?: string
          id?: string
          requester_id?: string
          status?: string
        }
        Relationships: []
      }
      daily_posts: {
        Row: {
          check_in_id: string | null
          check_in_missed: boolean
          created_at: string
          group_id: string | null
          id: string
          local_date: string
          morning_missed: boolean
          morning_ritual_posted_at: string | null
          morning_ritual_text: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_in_id?: string | null
          check_in_missed?: boolean
          created_at?: string
          group_id?: string | null
          id?: string
          local_date: string
          morning_missed?: boolean
          morning_ritual_posted_at?: string | null
          morning_ritual_text?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          check_in_id?: string | null
          check_in_missed?: boolean
          created_at?: string
          group_id?: string | null
          id?: string
          local_date?: string
          morning_missed?: boolean
          morning_ritual_posted_at?: string | null
          morning_ritual_text?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_posts_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: false
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "daily_posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_thoughts: {
        Row: {
          created_at: string
          group_id: string
          id: string
          local_date: string
          photo_url: string | null
          text: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          local_date: string
          photo_url?: string | null
          text?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          local_date?: string
          photo_url?: string | null
          text?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "daily_thoughts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      daily_workout_choices: {
        Row: {
          focus: string
          local_date: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          focus: string
          local_date: string
          updated_at?: string
          user_id: string
        }
        Update: {
          focus?: string
          local_date?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      daily_workout_push_sends: {
        Row: {
          created_at: string
          local_date: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          local_date: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          local_date?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      deferred_invites: {
        Row: {
          claimed_at: string | null
          created_at: string
          group_id: string
          id: string
          ip_hash: string
          ip_prefix_hash: string | null
          platform: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          created_at?: string
          group_id: string
          id?: string
          ip_hash: string
          ip_prefix_hash?: string | null
          platform: string
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          group_id?: string
          id?: string
          ip_hash?: string
          ip_prefix_hash?: string | null
          platform?: string
        }
        Relationships: []
      }
      earned_badges: {
        Row: {
          announced: boolean
          earned_at: string
          group_id: string
          id: string
          streak_days: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          announced?: boolean
          earned_at?: string
          group_id: string
          id?: string
          streak_days: number
          user_id: string
        }
        Update: {
          announced?: boolean
          earned_at?: string
          group_id?: string
          id?: string
          streak_days?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "earned_badges_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      evening_push_sends: {
        Row: {
          created_at: string
          group_ids: string[]
          hour: number
          local_date: string
          source: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_ids?: string[]
          hour: number
          local_date: string
          source?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_ids?: string[]
          hour?: number
          local_date?: string
          source?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      exercises: {
        Row: {
          category: string
          created_at: string
          description: string | null
          difficulty: string | null
          equipment: string
          focus: string | null
          id: string
          image_bg: string | null
          image_peak: string | null
          image_start: string | null
          instructions: string[]
          log_type: string
          muscles_detail: string[] | null
          name: string
          owner_id: string | null
          parts: string[]
          primary_muscles: string[]
          secondary_muscles: string[]
          source: string
          tips: string[]
          variation_group: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string
          description?: string | null
          difficulty?: string | null
          equipment?: string
          focus?: string | null
          id?: string
          image_bg?: string | null
          image_peak?: string | null
          image_start?: string | null
          instructions?: string[]
          log_type?: string
          muscles_detail?: string[] | null
          name: string
          owner_id?: string | null
          parts?: string[]
          primary_muscles?: string[]
          secondary_muscles?: string[]
          source?: string
          tips?: string[]
          variation_group?: string | null
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          difficulty?: string | null
          equipment?: string
          focus?: string | null
          id?: string
          image_bg?: string | null
          image_peak?: string | null
          image_start?: string | null
          instructions?: string[]
          log_type?: string
          muscles_detail?: string[] | null
          name?: string
          owner_id?: string | null
          parts?: string[]
          primary_muscles?: string[]
          secondary_muscles?: string[]
          source?: string
          tips?: string[]
          variation_group?: string | null
        }
        Relationships: []
      }
      fcm_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string
          platform: string
          token: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string
          platform: string
          token: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string
          platform?: string
          token?: string
          user_id?: string
        }
        Relationships: []
      }
      follow_notifications: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          kind: string
          push_claimed_at: string | null
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          kind: string
          push_claimed_at?: string | null
          recipient_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          kind?: string
          push_claimed_at?: string | null
          recipient_id?: string
        }
        Relationships: []
      }
      follows: {
        Row: {
          accepted_at: string | null
          created_at: string
          follower_id: string
          following_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          created_at?: string
          follower_id: string
          following_id: string
          status: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          follower_id?: string
          following_id?: string
          status?: string
        }
        Relationships: []
      }
      get_started: {
        Row: {
          all_done_shown_at: string | null
          created_at: string
          hidden_at: string | null
          how_it_works_done_at: string | null
          prior_meal_plan: boolean
          prior_plan: boolean
          rows: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          all_done_shown_at?: string | null
          created_at?: string
          hidden_at?: string | null
          how_it_works_done_at?: string | null
          prior_meal_plan?: boolean
          prior_plan?: boolean
          rows: string[]
          user_id: string
        }
        Update: {
          all_done_shown_at?: string | null
          created_at?: string
          hidden_at?: string | null
          how_it_works_done_at?: string | null
          prior_meal_plan?: boolean
          prior_plan?: boolean
          rows?: string[]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "get_started_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_member_departures: {
        Row: {
          group_id: string
          id: string
          joined_at: string | null
          left_at: string
          pact_signed_at: string | null
          personal_goal: string | null
          personal_goal_set_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          joined_at?: string | null
          left_at?: string
          pact_signed_at?: string | null
          personal_goal?: string | null
          personal_goal_set_at?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string | null
          left_at?: string
          pact_signed_at?: string | null
          personal_goal?: string | null
          personal_goal_set_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_member_departures_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          group_id: string
          id: string
          joined_at: string
          last_read_at: string
          pact_nudged_at: string | null
          pact_signed_at: string | null
          personal_goal: string | null
          personal_goal_set_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          id?: string
          joined_at?: string
          last_read_at?: string
          pact_nudged_at?: string | null
          pact_signed_at?: string | null
          personal_goal?: string | null
          personal_goal_set_at?: string | null
          user_id: string
        }
        Update: {
          group_id?: string
          id?: string
          joined_at?: string
          last_read_at?: string
          pact_nudged_at?: string | null
          pact_signed_at?: string | null
          personal_goal?: string | null
          personal_goal_set_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_messages: {
        Row: {
          body: string
          created_at: string
          group_id: string
          id: string
          image_url: string | null
          shared_plan_slug: string | null
          shared_workout_code: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          group_id: string
          id?: string
          image_url?: string | null
          shared_plan_slug?: string | null
          shared_workout_code?: string | null
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          group_id?: string
          id?: string
          image_url?: string | null
          shared_plan_slug?: string | null
          shared_workout_code?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_messages_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_messages_shared_plan_slug_fkey"
            columns: ["shared_plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
          {
            foreignKeyName: "group_messages_shared_workout_code_fkey"
            columns: ["shared_workout_code"]
            isOneToOne: false
            referencedRelation: "shared_workouts"
            referencedColumns: ["code"]
          },
        ]
      }
      groups: {
        Row: {
          about: string | null
          cover_path: string | null
          created_at: string
          days_per_week: number
          discoverable: boolean
          discovery_prompt_seen_at: string | null
          duration_days: number
          emoji: string
          ended_at: string | null
          ended_by: string | null
          frequency: string
          goal: string | null
          id: string
          is_public: boolean
          kind: string
          name: string
          owner_id: string
          pact_promise: string | null
          previous_duration_days: number | null
          previous_start_date: string | null
          solo_nudge_count: number
          solo_nudged_at: string | null
          start_date: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          cover_path?: string | null
          created_at?: string
          days_per_week?: number
          discoverable?: boolean
          discovery_prompt_seen_at?: string | null
          duration_days?: number
          emoji?: string
          ended_at?: string | null
          ended_by?: string | null
          frequency?: string
          goal?: string | null
          id?: string
          is_public?: boolean
          kind?: string
          name: string
          owner_id: string
          pact_promise?: string | null
          previous_duration_days?: number | null
          previous_start_date?: string | null
          solo_nudge_count?: number
          solo_nudged_at?: string | null
          start_date?: string
        }
        Update: {
          about?: string | null
          cover_path?: string | null
          created_at?: string
          days_per_week?: number
          discoverable?: boolean
          discovery_prompt_seen_at?: string | null
          duration_days?: number
          emoji?: string
          ended_at?: string | null
          ended_by?: string | null
          frequency?: string
          goal?: string | null
          id?: string
          is_public?: boolean
          kind?: string
          name?: string
          owner_id?: string
          pact_promise?: string | null
          previous_duration_days?: number | null
          previous_start_date?: string | null
          solo_nudge_count?: number
          solo_nudged_at?: string | null
          start_date?: string
        }
        Relationships: []
      }
      health_preferences: {
        Row: {
          connected: boolean
          show_workouts: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connected?: boolean
          show_workouts?: boolean
          user_id: string
        }
        Update: {
          connected?: boolean
          show_workouts?: boolean
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "health_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      hidden_posts: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: []
      }
      instagram_import_claims: {
        Row: {
          bucket: string
          hour: string
          imports: number
        }
        ComputedFields: never
        Insert: {
          bucket: string
          hour: string
          imports?: number
        }
        Update: {
          bucket?: string
          hour?: string
          imports?: number
        }
        Relationships: []
      }
      instagram_import_fills: {
        Row: {
          created_at: string
          result: NonNullable<Json>
          shortcode: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          result: NonNullable<Json>
          shortcode: string
          user_id: string
        }
        Update: {
          created_at?: string
          result?: NonNullable<Json>
          shortcode?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "instagram_import_fills_shortcode_fkey"
            columns: ["shortcode"]
            isOneToOne: false
            referencedRelation: "instagram_imports"
            referencedColumns: ["shortcode"]
          },
        ]
      }
      instagram_imports: {
        Row: {
          created_at: string
          creator_username: string | null
          result: Json | null
          scrape: Json | null
          shortcode: string
          source_url: string
          thumbnail_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          creator_username?: string | null
          result?: Json | null
          scrape?: Json | null
          shortcode: string
          source_url: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          creator_username?: string | null
          result?: Json | null
          scrape?: Json | null
          shortcode?: string
          source_url?: string
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      match_history: {
        Row: {
          action: string
          created_at: string
          day: string
          focus: string[]
          id: string
          signature: string
          user_id: string
          workout_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          day: string
          focus?: string[]
          id?: string
          signature: string
          user_id: string
          workout_id?: string | null
        }
        Update: {
          action?: string
          created_at?: string
          day?: string
          focus?: string[]
          id?: string
          signature?: string
          user_id?: string
          workout_id?: string | null
        }
        Relationships: []
      }
      match_setups: {
        Row: {
          completed_at: string
          equipment: string[]
          goal: string
          level: string
          minutes: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string
          equipment?: string[]
          goal?: string
          level?: string
          minutes?: number | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string
          equipment?: string[]
          goal?: string
          level?: string
          minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meal_attachments: {
        Row: {
          content_id: string
          kind: string
          owner_id: string
          snapshot: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          content_id: string
          kind: string
          owner_id: string
          snapshot: NonNullable<Json>
        }
        Update: {
          content_id?: string
          kind?: string
          owner_id?: string
          snapshot?: NonNullable<Json>
        }
        Relationships: []
      }
      meal_food_add_counts: {
        Row: {
          adds: number
          food_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adds?: number
          food_id: string
          updated_at?: string
        }
        Update: {
          adds?: number
          food_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_food_recent: {
        Row: {
          food_id: string
          used_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          food_id: string
          used_at?: string
          user_id: string
        }
        Update: {
          food_id?: string
          used_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_food_recent_food_id_fkey"
            columns: ["food_id"]
            isOneToOne: false
            referencedRelation: "meal_foods"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_food_searches: {
        Row: {
          fetched_at: string
          food_ids: string[]
          query: string
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          food_ids: string[]
          query: string
        }
        Update: {
          fetched_at?: string
          food_ids?: string[]
          query?: string
        }
        Relationships: []
      }
      meal_food_warm_control: {
        Row: {
          id: boolean
          lease_id: string | null
          leased_until: string | null
          token: string
        }
        ComputedFields: never
        Insert: {
          id?: boolean
          lease_id?: string | null
          leased_until?: string | null
          token?: string
        }
        Update: {
          id?: boolean
          lease_id?: string | null
          leased_until?: string | null
          token?: string
        }
        Relationships: []
      }
      meal_food_warm_terms: {
        Row: {
          attempted_at: string | null
          last_error: string | null
          lease_id: string | null
          leased_until: string | null
          ordinal: number
          term: string
          version: string
          warmed_at: string | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string | null
          last_error?: string | null
          lease_id?: string | null
          leased_until?: string | null
          ordinal?: number
          term: string
          version?: string
          warmed_at?: string | null
        }
        Update: {
          attempted_at?: string | null
          last_error?: string | null
          lease_id?: string | null
          leased_until?: string | null
          ordinal?: number
          term?: string
          version?: string
          warmed_at?: string | null
        }
        Relationships: []
      }
      meal_foods: {
        Row: {
          fetched_at: string
          id: string
          name: string
          nutrition: NonNullable<Json>
          owner_id: string | null
          portions: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          fetched_at?: string
          id: string
          name: string
          nutrition: NonNullable<Json>
          owner_id?: string | null
          portions: NonNullable<Json>
        }
        Update: {
          fetched_at?: string
          id?: string
          name?: string
          nutrition?: NonNullable<Json>
          owner_id?: string | null
          portions?: NonNullable<Json>
        }
        Relationships: []
      }
      meal_plan_eaten: {
        Row: {
          created_at: string
          eaten_on: string
          plan_slug: string
          slot: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          eaten_on: string
          plan_slug: string
          slot: string
          user_id: string
        }
        Update: {
          created_at?: string
          eaten_on?: string
          plan_slug?: string
          slot?: string
          user_id?: string
        }
        Relationships: []
      }
      meal_plans: {
        Row: {
          cover_url: string | null
          created_at: string
          days_per_week: number
          diets: string[]
          free_from: string[]
          free_from_with_swaps: string[]
          goals: string[]
          id: string
          ingredients: string[]
          name: string
          primary_diet: string | null
          published: boolean
          rhythms: string[]
          slug: string
          sort_order: number
          summary: string | null
          tags: string[]
          weeks: number
        }
        ComputedFields: never
        Insert: {
          cover_url?: string | null
          created_at?: string
          days_per_week?: number
          diets?: string[]
          free_from?: string[]
          free_from_with_swaps?: string[]
          goals?: string[]
          id?: string
          ingredients?: string[]
          name: string
          primary_diet?: string | null
          published?: boolean
          rhythms?: string[]
          slug: string
          sort_order?: number
          summary?: string | null
          tags?: string[]
          weeks: number
        }
        Update: {
          cover_url?: string | null
          created_at?: string
          days_per_week?: number
          diets?: string[]
          free_from?: string[]
          free_from_with_swaps?: string[]
          goals?: string[]
          id?: string
          ingredients?: string[]
          name?: string
          primary_diet?: string | null
          published?: boolean
          rhythms?: string[]
          slug?: string
          sort_order?: number
          summary?: string | null
          tags?: string[]
          weeks?: number
        }
        Relationships: []
      }
      meal_usda_budget: {
        Row: {
          hour: string
          requests: number
        }
        ComputedFields: never
        Insert: {
          hour: string
          requests?: number
        }
        Update: {
          hour?: string
          requests?: number
        }
        Relationships: []
      }
      meal_usda_warm_budget: {
        Row: {
          hour: string
          requests: number
        }
        ComputedFields: never
        Insert: {
          hour: string
          requests?: number
        }
        Update: {
          hour?: string
          requests?: number
        }
        Relationships: []
      }
      meals: {
        Row: {
          created_at: string
          id: string
          name: string
          snapshot: NonNullable<Json>
          source_idea: number | null
          source_meal_id: string | null
          source_name: string | null
          source_post_id: string | null
          source_url: string | null
          source_user_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          snapshot: NonNullable<Json>
          source_idea?: number | null
          source_meal_id?: string | null
          source_name?: string | null
          source_post_id?: string | null
          source_url?: string | null
          source_user_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          snapshot?: NonNullable<Json>
          source_idea?: number | null
          source_meal_id?: string | null
          source_name?: string | null
          source_post_id?: string | null
          source_url?: string | null
          source_user_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      member_meal_plans: {
        Row: {
          plan_slug: string
          started_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          plan_slug: string
          started_on: string
          updated_at?: string
          user_id: string
        }
        Update: {
          plan_slug?: string
          started_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      member_nudges: {
        Row: {
          created_at: string
          group_id: string
          id: string
          local_date: string
          nudger_id: string
          target_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          id?: string
          local_date: string
          nudger_id: string
          target_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          id?: string
          local_date?: string
          nudger_id?: string
          target_id?: string
        }
        Relationships: []
      }
      message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "group_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_preferences: {
        Row: {
          daily_reminder_enabled: boolean
          daily_reminder_time: string
          daily_workout_enabled: boolean
          email_enabled: boolean
          group_activity_enabled: boolean
          group_milestones_enabled: boolean
          morning_ritual_reminder_enabled: boolean
          nudges_enabled: boolean
          push_enabled: boolean
          tags_enabled: boolean
          updated_at: string
          user_id: string
          workout_complete_enabled: boolean
          workout_start_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          daily_workout_enabled?: boolean
          email_enabled?: boolean
          group_activity_enabled?: boolean
          group_milestones_enabled?: boolean
          morning_ritual_reminder_enabled?: boolean
          nudges_enabled?: boolean
          push_enabled?: boolean
          tags_enabled?: boolean
          updated_at?: string
          user_id: string
          workout_complete_enabled?: boolean
          workout_start_enabled?: boolean
        }
        Update: {
          daily_reminder_enabled?: boolean
          daily_reminder_time?: string
          daily_workout_enabled?: boolean
          email_enabled?: boolean
          group_activity_enabled?: boolean
          group_milestones_enabled?: boolean
          morning_ritual_reminder_enabled?: boolean
          nudges_enabled?: boolean
          push_enabled?: boolean
          tags_enabled?: boolean
          updated_at?: string
          user_id?: string
          workout_complete_enabled?: boolean
          workout_start_enabled?: boolean
        }
        Relationships: []
      }
      notification_reads: {
        Row: {
          item_key: string
          read_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          item_key: string
          read_at?: string
          user_id: string
        }
        Update: {
          item_key?: string
          read_at?: string
          user_id?: string
        }
        Relationships: []
      }
      onboarding_step_events: {
        Row: {
          id: string
          journey_id: string
          occurred_at: string
          path: string
          step: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          journey_id: string
          occurred_at?: string
          path: string
          step: string
          user_id?: string | null
        }
        Update: {
          id?: string
          journey_id?: string
          occurred_at?: string
          path?: string
          step?: string
          user_id?: string | null
        }
        Relationships: []
      }
      pact_member_seen: {
        Row: {
          created_at: string
          group_id: string
          kind: string
          pact_start: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          kind: string
          pact_start: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          kind?: string
          pact_start?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pact_member_seen_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      partner_queue: {
        Row: {
          entered_at: string
          goal: string | null
          id: string
          matched_at: string | null
          recent_activity_at: string
          released_count: number
          reliability_score_internal: number
          solo_group_id: string | null
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          entered_at?: string
          goal?: string | null
          id?: string
          matched_at?: string | null
          recent_activity_at?: string
          released_count?: number
          reliability_score_internal?: number
          solo_group_id?: string | null
          status?: string
          user_id: string
        }
        Update: {
          entered_at?: string
          goal?: string | null
          id?: string
          matched_at?: string | null
          recent_activity_at?: string
          released_count?: number
          reliability_score_internal?: number
          solo_group_id?: string | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_queue_solo_group_id_fkey"
            columns: ["solo_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      partnerships: {
        Row: {
          created_at: string
          duration_days: number
          ended_at: string | null
          ended_by: string | null
          ended_reason: string | null
          expires_at: string
          group_id: string | null
          id: string
          matched_at: string
          shared_streak: number
          started_at: string | null
          status: string
          user_1_accepted_at: string | null
          user_1_id: string
          user_2_accepted_at: string | null
          user_2_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_days?: number
          ended_at?: string | null
          ended_by?: string | null
          ended_reason?: string | null
          expires_at?: string
          group_id?: string | null
          id?: string
          matched_at?: string
          shared_streak?: number
          started_at?: string | null
          status?: string
          user_1_accepted_at?: string | null
          user_1_id: string
          user_2_accepted_at?: string | null
          user_2_id: string
        }
        Update: {
          created_at?: string
          duration_days?: number
          ended_at?: string | null
          ended_by?: string | null
          ended_reason?: string | null
          expires_at?: string
          group_id?: string | null
          id?: string
          matched_at?: string
          shared_streak?: number
          started_at?: string | null
          status?: string
          user_1_accepted_at?: string | null
          user_1_id?: string
          user_2_accepted_at?: string | null
          user_2_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partnerships_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_answers: {
        Row: {
          allergies: string[] | null
          days: number | null
          diet: string | null
          dislikes: string[] | null
          equipment: string[] | null
          experience: string | null
          meal_goal: string | null
          meal_rhythm: string | null
          restrictions: string[] | null
          updated_at: string
          user_id: string
          workout_goal: string | null
        }
        ComputedFields: never
        Insert: {
          allergies?: string[] | null
          days?: number | null
          diet?: string | null
          dislikes?: string[] | null
          equipment?: string[] | null
          experience?: string | null
          meal_goal?: string | null
          meal_rhythm?: string | null
          restrictions?: string[] | null
          updated_at?: string
          user_id: string
          workout_goal?: string | null
        }
        Update: {
          allergies?: string[] | null
          days?: number | null
          diet?: string | null
          dislikes?: string[] | null
          equipment?: string[] | null
          experience?: string | null
          meal_goal?: string | null
          meal_rhythm?: string | null
          restrictions?: string[] | null
          updated_at?: string
          user_id?: string
          workout_goal?: string | null
        }
        Relationships: []
      }
      plan_days: {
        Row: {
          created_at: string
          day_number: number
          id: string
          minutes: string | null
          moves: NonNullable<Json>
          muscles: NonNullable<Json>
          note: string | null
          plan_id: string
          title: string
          week_number: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_number: number
          id?: string
          minutes?: string | null
          moves?: NonNullable<Json>
          muscles?: NonNullable<Json>
          note?: string | null
          plan_id: string
          title: string
          week_number?: number | null
        }
        Update: {
          created_at?: string
          day_number?: number
          id?: string
          minutes?: string | null
          moves?: NonNullable<Json>
          muscles?: NonNullable<Json>
          note?: string | null
          plan_id?: string
          title?: string
          week_number?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "plan_days_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_invite_notifications: {
        Row: {
          actor_id: string
          created_at: string
          group_id: string
          id: string
          plan_id: string
          recipient_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          group_id: string
          id?: string
          plan_id: string
          recipient_id: string
        }
        Update: {
          actor_id?: string
          created_at?: string
          group_id?: string
          id?: string
          plan_id?: string
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_invite_notifications_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_invite_notifications_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plan_workout_logs: {
        Row: {
          check_in_id: string | null
          completed_at: string
          day_number: number
          id: string
          session_id: string | null
          user_plan_id: string
          week: number
        }
        ComputedFields: never
        Insert: {
          check_in_id?: string | null
          completed_at?: string
          day_number: number
          id?: string
          session_id?: string | null
          user_plan_id: string
          week: number
        }
        Update: {
          check_in_id?: string | null
          completed_at?: string
          day_number?: number
          id?: string
          session_id?: string | null
          user_plan_id?: string
          week?: number
        }
        Relationships: [
          {
            foreignKeyName: "plan_workout_logs_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: true
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_workout_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plan_workout_logs_user_plan_id_fkey"
            columns: ["user_plan_id"]
            isOneToOne: false
            referencedRelation: "user_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          cover_credit: string | null
          cover_url: string | null
          created_at: string
          days_per_week: number
          equipment_key: string
          focus_line: string | null
          gear: string[]
          gear_short: string | null
          goal: string
          id: string
          is_published: boolean
          level: string
          minutes: string
          name: string
          note: string | null
          progression_rule: string
          safety_note: string
          slug: string
          sort_order: number
          summary: string
          week_notes: NonNullable<Json>
          weeks: number
        }
        ComputedFields: never
        Insert: {
          cover_credit?: string | null
          cover_url?: string | null
          created_at?: string
          days_per_week: number
          equipment_key: string
          focus_line?: string | null
          gear?: string[]
          gear_short?: string | null
          goal: string
          id?: string
          is_published?: boolean
          level: string
          minutes: string
          name: string
          note?: string | null
          progression_rule: string
          safety_note: string
          slug: string
          sort_order?: number
          summary: string
          week_notes?: NonNullable<Json>
          weeks: number
        }
        Update: {
          cover_credit?: string | null
          cover_url?: string | null
          created_at?: string
          days_per_week?: number
          equipment_key?: string
          focus_line?: string | null
          gear?: string[]
          gear_short?: string | null
          goal?: string
          id?: string
          is_published?: boolean
          level?: string
          minutes?: string
          name?: string
          note?: string | null
          progression_rule?: string
          safety_note?: string
          slug?: string
          sort_order?: number
          summary?: string
          week_notes?: NonNullable<Json>
          weeks?: number
        }
        Relationships: []
      }
      post_comments: {
        Row: {
          body: string
          check_in_id: string | null
          created_at: string
          id: string
          media_type: string | null
          media_url: string | null
          parent_comment_id: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          check_in_id?: string | null
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          parent_comment_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          body?: string
          check_in_id?: string | null
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          parent_comment_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: false
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "daily_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reactions: {
        Row: {
          check_in_id: string | null
          created_at: string
          emoji: string
          id: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          check_in_id?: string | null
          created_at?: string
          emoji: string
          id?: string
          post_id: string
          user_id: string
        }
        Update: {
          check_in_id?: string | null
          created_at?: string
          emoji?: string
          id?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reactions_check_in_id_fkey"
            columns: ["check_in_id"]
            isOneToOne: false
            referencedRelation: "check_ins"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reactions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "daily_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          app_version: string
          avatar_color: string
          avatar_url: string | null
          bio: string | null
          birthday: string | null
          created_at: string
          feature_intros_seen: string[] | null
          health_prompt_seen_at: string | null
          id: string
          interests: string[]
          is_private: boolean
          last_post_audience: Json | null
          name: string
          new_version_enabled: boolean
          new_version_seen_at: string | null
          plan_quiz: Json | null
          privacy_chosen_at: string | null
          seen_logger_check_tip_at: string | null
          signup_flow: string | null
          streak_freezes_available: number
          timezone: string
          username: string | null
          weight_unit: string
          whats_new_seen: string | null
        }
        ComputedFields: never
        Insert: {
          app_version?: string
          avatar_color?: string
          avatar_url?: string | null
          bio?: string | null
          birthday?: string | null
          created_at?: string
          feature_intros_seen?: string[] | null
          health_prompt_seen_at?: string | null
          id: string
          interests?: string[]
          is_private?: boolean
          last_post_audience?: Json | null
          name?: string
          new_version_enabled?: boolean
          new_version_seen_at?: string | null
          plan_quiz?: Json | null
          privacy_chosen_at?: string | null
          seen_logger_check_tip_at?: string | null
          signup_flow?: string | null
          streak_freezes_available?: number
          timezone?: string
          username?: string | null
          weight_unit?: string
          whats_new_seen?: string | null
        }
        Update: {
          app_version?: string
          avatar_color?: string
          avatar_url?: string | null
          bio?: string | null
          birthday?: string | null
          created_at?: string
          feature_intros_seen?: string[] | null
          health_prompt_seen_at?: string | null
          id?: string
          interests?: string[]
          is_private?: boolean
          last_post_audience?: Json | null
          name?: string
          new_version_enabled?: boolean
          new_version_seen_at?: string | null
          plan_quiz?: Json | null
          privacy_chosen_at?: string | null
          seen_logger_check_tip_at?: string | null
          signup_flow?: string | null
          streak_freezes_available?: number
          timezone?: string
          username?: string | null
          weight_unit?: string
          whats_new_seen?: string | null
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          last_used_at: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          last_used_at?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          last_used_at?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: []
      }
      quiz_plans: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          id: string
          meals: Json | null
          plan_answers: NonNullable<Json>
          quiz_date: string
          seed: string
          started_at: string | null
          started_on: string | null
          user_id: string
          utm: NonNullable<Json>
          workouts: Json | null
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          id?: string
          meals?: Json | null
          plan_answers: NonNullable<Json>
          quiz_date: string
          seed: string
          started_at?: string | null
          started_on?: string | null
          user_id: string
          utm?: NonNullable<Json>
          workouts?: Json | null
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          id?: string
          meals?: Json | null
          plan_answers?: NonNullable<Json>
          quiz_date?: string
          seed?: string
          started_at?: string | null
          started_on?: string | null
          user_id?: string
          utm?: NonNullable<Json>
          workouts?: Json | null
        }
        Relationships: []
      }
      quiz_signups: {
        Row: {
          app_opened_at: string | null
          created_at: string
          setup_done_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          app_opened_at?: string | null
          created_at?: string
          setup_done_at?: string | null
          user_id: string
        }
        Update: {
          app_opened_at?: string | null
          created_at?: string
          setup_done_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_events: {
        Row: {
          claimed_at: string | null
          created_at: string
          event: string
          id: string
          ip_hash: string
          partner_id: string
          platform: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          created_at?: string
          event: string
          id?: string
          ip_hash: string
          partner_id: string
          platform: string
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          event?: string
          id?: string
          ip_hash?: string
          partner_id?: string
          platform?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_events_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_installs: {
        Row: {
          created_at: string
          id: string
          linked_at: string | null
          partner_id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          linked_at?: string | null
          partner_id: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          linked_at?: string | null
          partner_id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "referral_installs_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_partners: {
        Row: {
          created_at: string
          crew_id: string | null
          dashboard_key: string
          id: string
          instagram_followers: number
          name: string
          payout_per_member_cents: number
          revenue_share_bps: number | null
          share_ends_at: string | null
          share_starts_at: string | null
          short_link: string | null
          slug: string
          tiktok_followers: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          crew_id?: string | null
          dashboard_key?: string
          id?: string
          instagram_followers?: number
          name: string
          payout_per_member_cents?: number
          revenue_share_bps?: number | null
          share_ends_at?: string | null
          share_starts_at?: string | null
          short_link?: string | null
          slug: string
          tiktok_followers?: number
        }
        Update: {
          created_at?: string
          crew_id?: string | null
          dashboard_key?: string
          id?: string
          instagram_followers?: number
          name?: string
          payout_per_member_cents?: number
          revenue_share_bps?: number | null
          share_ends_at?: string | null
          share_starts_at?: string | null
          short_link?: string | null
          slug?: string
          tiktok_followers?: number
        }
        Relationships: [
          {
            foreignKeyName: "referral_partners_crew_id_fkey"
            columns: ["crew_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_payments: {
        Row: {
          created_at: string
          event_type: string
          gross_cents: number
          id: string
          net_cents: number
          occurred_at: string
          partner_cents: number
          partner_id: string
          product_id: string | null
          rc_event_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          gross_cents: number
          id?: string
          net_cents: number
          occurred_at: string
          partner_cents: number
          partner_id: string
          product_id?: string | null
          rc_event_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          event_type?: string
          gross_cents?: number
          id?: string
          net_cents?: number
          occurred_at?: string
          partner_cents?: number
          partner_id?: string
          product_id?: string | null
          rc_event_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_payments_partner_id_fkey"
            columns: ["partner_id"]
            isOneToOne: false
            referencedRelation: "referral_partners"
            referencedColumns: ["id"]
          },
        ]
      }
      report_alert_deliveries: {
        Row: {
          claimed_at: string | null
          completed_at: string | null
          email_status: string
          push_status: string
          report_id: string
          request_id: number | null
          token: string
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          completed_at?: string | null
          email_status?: string
          push_status?: string
          report_id: string
          request_id?: number | null
          token?: string
        }
        Update: {
          claimed_at?: string | null
          completed_at?: string | null
          email_status?: string
          push_status?: string
          report_id?: string
          request_id?: number | null
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "report_alert_deliveries_report_id_fkey"
            columns: ["report_id"]
            isOneToOne: true
            referencedRelation: "content_reports"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_meals: {
        Row: {
          code: string
          created_at: string
          meal_id: string
          owner_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          meal_id: string
          owner_id: string
        }
        Update: {
          code?: string
          created_at?: string
          meal_id?: string
          owner_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_meals_meal_id_fkey"
            columns: ["meal_id"]
            isOneToOne: true
            referencedRelation: "meals"
            referencedColumns: ["id"]
          },
        ]
      }
      shared_plans: {
        Row: {
          code: string
          created_at: string
          id: string
          owner_id: string
          plan_slug: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          owner_id: string
          plan_slug: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          owner_id?: string
          plan_slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "shared_plans_plan_slug_fkey"
            columns: ["plan_slug"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["slug"]
          },
        ]
      }
      shared_workouts: {
        Row: {
          code: string
          cover_url: string | null
          created_at: string
          discover: boolean
          equipment: string | null
          exercises: NonNullable<Json>
          id: string
          name: string
          owner_id: string
          pactara_key: string | null
          updated_at: string
          workout_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          cover_url?: string | null
          created_at?: string
          discover?: boolean
          equipment?: string | null
          exercises?: NonNullable<Json>
          id?: string
          name: string
          owner_id: string
          pactara_key?: string | null
          updated_at?: string
          workout_id?: string | null
        }
        Update: {
          code?: string
          cover_url?: string | null
          created_at?: string
          discover?: boolean
          equipment?: string | null
          exercises?: NonNullable<Json>
          id?: string
          name?: string
          owner_id?: string
          pactara_key?: string | null
          updated_at?: string
          workout_id?: string | null
        }
        Relationships: []
      }
      social_post_cheers: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_cheers_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_comment_likes: {
        Row: {
          comment_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_comment_likes_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "social_post_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_comments: {
        Row: {
          body: string
          created_at: string
          id: string
          media_type: string | null
          media_url: string | null
          parent_comment_id: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          parent_comment_id?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          media_type?: string | null
          media_url?: string | null
          parent_comment_id?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_comments_parent_comment_id_fkey"
            columns: ["parent_comment_id"]
            isOneToOne: false
            referencedRelation: "social_post_comments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_crews: {
        Row: {
          group_id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          post_id: string
        }
        Update: {
          group_id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_crews_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "social_post_crews_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_items: {
        Row: {
          cover_s: number | null
          crop: Json | null
          duration_s: number | null
          id: string
          kind: string
          muted: boolean
          path: string
          position: number
          post_id: string
          poster_path: string | null
          trim_end: number | null
          trim_start: number | null
        }
        ComputedFields: never
        Insert: {
          cover_s?: number | null
          crop?: Json | null
          duration_s?: number | null
          id?: string
          kind: string
          muted?: boolean
          path: string
          position: number
          post_id: string
          poster_path?: string | null
          trim_end?: number | null
          trim_start?: number | null
        }
        Update: {
          cover_s?: number | null
          crop?: Json | null
          duration_s?: number | null
          id?: string
          kind?: string
          muted?: boolean
          path?: string
          position?: number
          post_id?: string
          poster_path?: string | null
          trim_end?: number | null
          trim_start?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "social_post_items_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_saves: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_saves_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_post_tags: {
        Row: {
          created_at: string
          notified_at: string | null
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          notified_at?: string | null
          post_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          notified_at?: string | null
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "social_post_tags_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      social_posts: {
        Row: {
          audience: string
          audience_everyone: boolean
          caption: string
          comments_on: boolean
          created_at: string
          credit_user_id: string | null
          id: string
          meal: Json | null
          pinned_at: string | null
          skip_discover: boolean
          status: string
          updated_at: string
          user_id: string
          workout: Json | null
          workout_id: string | null
          workout_session_id: string | null
        }
        ComputedFields: never
        Insert: {
          audience?: string
          audience_everyone?: boolean
          caption?: string
          comments_on?: boolean
          created_at?: string
          credit_user_id?: string | null
          id?: string
          meal?: Json | null
          pinned_at?: string | null
          skip_discover?: boolean
          status?: string
          updated_at?: string
          user_id: string
          workout?: Json | null
          workout_id?: string | null
          workout_session_id?: string | null
        }
        Update: {
          audience?: string
          audience_everyone?: boolean
          caption?: string
          comments_on?: boolean
          created_at?: string
          credit_user_id?: string | null
          id?: string
          meal?: Json | null
          pinned_at?: string | null
          skip_discover?: boolean
          status?: string
          updated_at?: string
          user_id?: string
          workout?: Json | null
          workout_id?: string | null
          workout_session_id?: string | null
        }
        Relationships: []
      }
      split_workout_logs: {
        Row: {
          created_at: string
          local_date: string
          minutes: number | null
          part: string
          split: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          local_date: string
          minutes?: number | null
          part: string
          split: string
          user_id: string
        }
        Update: {
          created_at?: string
          local_date?: string
          minutes?: number | null
          part?: string
          split?: string
          user_id?: string
        }
        Relationships: []
      }
      streak_freezes_used: {
        Row: {
          created_at: string
          freeze_date: string
          group_id: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          freeze_date: string
          group_id: string
          id?: string
          kind?: string
          user_id: string
        }
        Update: {
          created_at?: string
          freeze_date?: string
          group_id?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "streak_freezes_used_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      subscriptions: {
        Row: {
          auto_renew_off_at: string | null
          created_at: string
          entitlement: string | null
          expires_at: string | null
          is_active: boolean
          last_event_at: string | null
          last_event_type: string | null
          period_type: string | null
          product_id: string | null
          store: string | null
          trial_ends_at: string | null
          trial_reminder_sent_at: string | null
          trial_started_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auto_renew_off_at?: string | null
          created_at?: string
          entitlement?: string | null
          expires_at?: string | null
          is_active?: boolean
          last_event_at?: string | null
          last_event_type?: string | null
          period_type?: string | null
          product_id?: string | null
          store?: string | null
          trial_ends_at?: string | null
          trial_reminder_sent_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          auto_renew_off_at?: string | null
          created_at?: string
          entitlement?: string | null
          expires_at?: string | null
          is_active?: boolean
          last_event_at?: string | null
          last_event_type?: string | null
          period_type?: string | null
          product_id?: string | null
          store?: string | null
          trial_ends_at?: string | null
          trial_reminder_sent_at?: string | null
          trial_started_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      training_splits: {
        Row: {
          created_at: string
          days: number[]
          last_done_on: string | null
          position: number
          split: string
          starts_on: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days: number[]
          last_done_on?: string | null
          position?: number
          split: string
          starts_on: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days?: number[]
          last_done_on?: string | null
          position?: number
          split?: string
          starts_on?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_badge_counts: {
        Row: {
          count: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          count?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: []
      }
      user_plans: {
        Row: {
          completed_at: string | null
          created_at: string
          current_week: number
          id: string
          next_day: number
          paused_at: string | null
          plan_id: string
          started_at: string
          starts_on: string | null
          status: string
          training_days: number[] | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_week?: number
          id?: string
          next_day?: number
          paused_at?: string | null
          plan_id: string
          started_at?: string
          starts_on?: string | null
          status?: string
          training_days?: number[] | null
          updated_at?: string
          user_id: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_week?: number
          id?: string
          next_day?: number
          paused_at?: string | null
          plan_id?: string
          started_at?: string
          starts_on?: string | null
          status?: string
          training_days?: number[] | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_plans_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      widget_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          revoked_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          revoked_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      workout_cheers: {
        Row: {
          created_at: string
          emoji: string
          group_id: string
          id: string
          session_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          group_id: string
          id?: string
          session_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          group_id?: string
          id?: string
          session_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_cheers_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_cheers_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_cover_photos: {
        Row: {
          credit: string
          equipment: string[]
          focus: string
          key: string
          slot: number
          source: string
          source_url: string
          url: string
        }
        ComputedFields: never
        Insert: {
          credit: string
          equipment?: string[]
          focus: string
          key: string
          slot: number
          source: string
          source_url: string
          url: string
        }
        Update: {
          credit?: string
          equipment?: string[]
          focus?: string
          key?: string
          slot?: number
          source?: string
          source_url?: string
          url?: string
        }
        Relationships: []
      }
      workout_sessions: {
        Row: {
          check_in_ids: string[]
          commitment_text: string | null
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          group_id: string
          id: string
          local_date: string
          logged_at: string | null
          post_id: string | null
          proof_completed: boolean
          start_notification_sent: boolean
          started_at: string
          status: string
          summary: Json | null
          title: string | null
          updated_at: string
          user_id: string
          workout_id: string | null
        }
        ComputedFields: never
        Insert: {
          check_in_ids?: string[]
          commitment_text?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          group_id: string
          id?: string
          local_date: string
          logged_at?: string | null
          post_id?: string | null
          proof_completed?: boolean
          start_notification_sent?: boolean
          started_at?: string
          status?: string
          summary?: Json | null
          title?: string | null
          updated_at?: string
          user_id: string
          workout_id?: string | null
        }
        Update: {
          check_in_ids?: string[]
          commitment_text?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          group_id?: string
          id?: string
          local_date?: string
          logged_at?: string | null
          post_id?: string | null
          proof_completed?: boolean
          start_notification_sent?: boolean
          started_at?: string
          status?: string
          summary?: Json | null
          title?: string | null
          updated_at?: string
          user_id?: string
          workout_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "daily_posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_sessions_workout_id_fkey"
            columns: ["workout_id"]
            isOneToOne: false
            referencedRelation: "workouts"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_set_logs: {
        Row: {
          created_at: string
          done_at: string
          exercise_id: string
          id: string
          is_pr: boolean
          local_date: string
          position: number
          reps: number | null
          seconds: number | null
          session_id: string | null
          set_no: number
          unit: string
          user_id: string
          weight: number | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          done_at?: string
          exercise_id: string
          id?: string
          is_pr?: boolean
          local_date: string
          position?: number
          reps?: number | null
          seconds?: number | null
          session_id?: string | null
          set_no: number
          unit?: string
          user_id: string
          weight?: number | null
        }
        Update: {
          created_at?: string
          done_at?: string
          exercise_id?: string
          id?: string
          is_pr?: boolean
          local_date?: string
          position?: number
          reps?: number | null
          seconds?: number | null
          session_id?: string | null
          set_no?: number
          unit?: string
          user_id?: string
          weight?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "workout_set_logs_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_set_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "workout_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      workouts: {
        Row: {
          cover_key: string | null
          created_at: string
          equipment: string | null
          exercises: NonNullable<Json>
          id: string
          last_done_at: string | null
          match_minutes: number | null
          name: string
          source_day: number | null
          source_name: string | null
          source_post_id: string | null
          source_session_id: string | null
          source_share_code: string | null
          source_url: string | null
          source_user_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cover_key?: string | null
          created_at?: string
          equipment?: string | null
          exercises?: NonNullable<Json>
          id?: string
          last_done_at?: string | null
          match_minutes?: number | null
          name: string
          source_day?: number | null
          source_name?: string | null
          source_post_id?: string | null
          source_session_id?: string | null
          source_share_code?: string | null
          source_url?: string | null
          source_user_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cover_key?: string | null
          created_at?: string
          equipment?: string | null
          exercises?: NonNullable<Json>
          id?: string
          last_done_at?: string | null
          match_minutes?: number | null
          name?: string
          source_day?: number | null
          source_name?: string | null
          source_post_id?: string | null
          source_session_id?: string | null
          source_share_code?: string | null
          source_url?: string | null
          source_user_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_cover_key_fkey"
            columns: ["cover_key"]
            isOneToOne: false
            referencedRelation: "workout_cover_photos"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "workouts_source_post_id_fkey"
            columns: ["source_post_id"]
            isOneToOne: false
            referencedRelation: "social_posts"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bump_meal_food_adds: { Args: { _ids: string[] }; Returns: undefined }
      caller_on_new_version: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_read_follow_notification: {
        Args: { actor: string; recipient: string }
        Returns: boolean
      }
      can_read_follow_notifications: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      can_read_library_comment: {
        Args: { _author_id: string; _post_id: string }
        Returns: boolean
      }
      can_see_social_post: {
        Args: { _post_id: string; _viewer: string }
        Returns: boolean
      }
      can_tag_user: {
        Args: {
          _audience: string
          _author: string
          _group_ids: string[]
          _target: string
        }
        Returns: boolean
      }
      can_use_home_checkin: { Args: { _id: string }; Returns: boolean }
      can_view_new_shared_checkin: { Args: { _id: string }; Returns: boolean }
      can_view_solo_daily_post: { Args: { _post: string }; Returns: boolean }
      cancel_crew_join_request: {
        Args: { _request_id: string }
        Returns: string
      }
      check_in_belongs_to_post: {
        Args: { _check_in: string; _post: string }
        Returns: boolean
      }
      choose_profile_privacy: { Args: { private: boolean }; Returns: undefined }
      claim_announcement: {
        Args: { _announcement: string; _user_id: string }
        Returns: boolean
      }
      claim_crew_discovery_prompt: {
        Args: { _group_id: string }
        Returns: Json
      }
      claim_daily_workout_push: {
        Args: { _local_date: string; _user_id: string }
        Returns: boolean
      }
      claim_evening_push: {
        Args: { _hour: number; _local_date: string; _user_id: string }
        Returns: boolean
      }
      claim_follow_pushes: {
        Args: { actor: string }
        Returns: {
          actor_id: string
          created_at: string
          id: string
          kind: string
          push_claimed_at: string | null
          recipient_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "follow_notifications"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_instagram_import: {
        Args: { _bucket: string; _limit?: number }
        Returns: boolean
      }
      claim_meal_food_warm_run: {
        Args: { _terms: string[]; _token: string }
        Returns: string
      }
      claim_meal_food_warm_term: {
        Args: { _lease: string; _version: string }
        Returns: string
      }
      claim_meal_usda_request: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      claim_meal_usda_search: { Args: { _requests: number }; Returns: boolean }
      claim_meal_usda_warm_search: {
        Args: { _requests: number }
        Returns: boolean
      }
      claim_report_alert: {
        Args: { _id: string; _token: string }
        Returns: boolean
      }
      claim_social_post_tag_pushes: {
        Args: { _post_id: string }
        Returns: string[]
      }
      complete_crew_cover_review: {
        Args: { _expected_path: string; _id: string }
        Returns: undefined
      }
      complete_crew_join_goal: {
        Args: { _goal?: string; _group_id: string }
        Returns: boolean
      }
      complete_plan_day: {
        Args: {
          _check_in_ids?: string[]
          _day: number
          _session_id?: string
          _user_plan_id: string
          _week: number
        }
        Returns: Json
      }
      consume_announcement_ticket: {
        Args: { _token: string }
        Returns: boolean
      }
      create_library_meal_post: {
        Args: {
          _audience: string
          _caption: string
          _comments_on: boolean
          _credit_user_id: string
          _group_ids: string[]
          _items: Json
          _meal_id: string
          _skip_discover: boolean
          _tags: string[]
          _workout: Json
          _workout_id: string
          _workout_session_id: string
        }
        Returns: string
      }
      create_library_post_v2: {
        Args: {
          _audience: string
          _caption: string
          _comments_on: boolean
          _credit_user_id: string
          _group_ids: string[]
          _items: Json
          _skip_discover: boolean
          _tags: string[]
          _workout: Json
          _workout_id: string
          _workout_session_id: string
        }
        Returns: string
      }
      create_social_post: {
        Args: {
          _caption: string
          _comments_on: boolean
          _credit_user_id: string
          _everyone: boolean
          _group_ids: string[]
          _items: Json
          _skip_discover: boolean
          _tags: string[]
          _workout: Json
          _workout_id: string
          _workout_session_id: string
        }
        Returns: string
      }
      crew_active_plans: {
        Args: Record<PropertyKey, never>
        Returns: {
          current_week: number
          plan_name: string
          plan_slug: string
          user_id: string
          weeks: number
        }[]
      }
      crew_checkin_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          activity: string
          checkin_date: string
          created_at: string
          group_id: string
          id: string
          mood: string
          note: string
          photo_url: string
          user_id: string
        }[]
      }
      crew_daily_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          check_in_id: string
          check_in_missed: boolean
          group_id: string
          local_date: string
          morning_ritual_posted_at: string
          morning_ritual_text: string
          user_id: string
        }[]
      }
      crew_is_active: { Args: { _group_id: string }; Returns: boolean }
      crew_on_plan: {
        Args: { _plan_id: string }
        Returns: {
          current_week: number
          status: string
          user_id: string
        }[]
      }
      crew_participant: {
        Args: { _is_public: boolean; _owner: string; _user: string }
        Returns: boolean
      }
      crew_split_days: {
        Args: Record<PropertyKey, never>
        Returns: {
          days: number[]
          starts_on: string
          user_id: string
        }[]
      }
      crew_workout_status: {
        Args: Record<PropertyKey, never>
        Returns: {
          group_id: string
          id: string
          started_at: string
          status: string
          user_id: string
        }[]
      }
      decide_crew_join_request: {
        Args: { _decision: string; _request_id: string }
        Returns: Json
      }
      discover_author_visible: {
        Args: { _owner: string; _viewer: string }
        Returns: boolean
      }
      discover_owner_eligible: { Args: { _owner: string }; Returns: boolean }
      discover_plan_starts: { Args: Record<PropertyKey, never>; Returns: Json }
      discover_search_text: { Args: { value: string }; Returns: string }
      discover_workout_feed: {
        Args: Record<PropertyKey, never>
        Returns: {
          code: string
          cover_url: string
          created_at: string
          did_it: number
          equipment: string
          exercises: Json
          my_copy_exercises: Json
          my_copy_id: string
          my_copy_name: string
          name: string
          owner_id: string
          owner_name: string
          pactara: boolean
          saves: number
          saves_week: number
        }[]
      }
      dispatch_workout_match_announcement: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      end_crew: { Args: { _group_id: string }; Returns: undefined }
      exercise_muscles_detail: {
        Args: { _name: string; _primary: string[] }
        Returns: string[]
      }
      finish_meal_food_warm_term: {
        Args: {
          _error: string
          _lease: string
          _success: boolean
          _term: string
          _version: string
        }
        Returns: undefined
      }
      follow_user: { Args: { target: string }; Returns: Json }
      get_blocked_terms: { Args: Record<PropertyKey, never>; Returns: string[] }
      get_cheer_people: { Args: { _id: string; _kind: string }; Returns: Json }
      get_follow_profile_stats: { Args: { target: string }; Returns: Json }
      get_home_checkin_social: { Args: { _id: string }; Returns: Json }
      get_my_app_prefs: {
        Args: Record<PropertyKey, never>
        Returns: {
          app_version: string
          bio: string
          birthday: string
          interests: string[]
          is_private: boolean
          new_version_enabled: boolean
          new_version_seen_at: string
          privacy_chosen_at: string
          username: string
        }[]
      }
      get_my_feature_intros: {
        Args: Record<PropertyKey, never>
        Returns: string[]
      }
      get_my_logger_check_tip_seen: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_my_plan_answers: {
        Args: Record<PropertyKey, never>
        Returns: {
          allergies: string[] | null
          days: number | null
          diet: string | null
          dislikes: string[] | null
          equipment: string[] | null
          experience: string | null
          meal_goal: string | null
          meal_rhythm: string | null
          restrictions: string[] | null
          updated_at: string
          user_id: string
          workout_goal: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "plan_answers"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_plan_quiz: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_post_audience: { Args: Record<PropertyKey, never>; Returns: Json }
      get_new_home_checkins: { Args: { _ids: string[] }; Returns: Json }
      get_new_home_refs: {
        Args: { _before?: Json; _tab: string }
        Returns: Json
      }
      get_new_home_suggestions: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_profile: { Args: { target: string }; Returns: Json }
      get_profile_checkins: {
        Args: { _before?: Json; _limit?: number; _target: string }
        Returns: Json
      }
      get_redesign_activity_extras: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_social_list: {
        Args: {
          direction: string
          page_offset?: number
          query_text?: string
          target: string
        }
        Returns: Json
      }
      get_taggable_people: {
        Args: { _audience: string; _group_ids: string[] }
        Returns: Json
      }
      get_usernames: {
        Args: { _ids: string[] }
        Returns: {
          id: string
          username: string
        }[]
      }
      get_visible_follow_profile_stats: {
        Args: { target: string; viewer: string }
        Returns: Json
      }
      home_checkin_action: {
        Args: { _action: string; _body?: string; _id: string }
        Returns: undefined
      }
      increment_badge_counts: {
        Args: { _user_ids: string[] }
        Returns: {
          count: number
          user_id: string
        }[]
      }
      invite_crew_to_plan: {
        Args: { _group_id: string; _plan_id: string }
        Returns: {
          id: string
          recipient_id: string
        }[]
      }
      is_counted_check_in: { Args: { _id: string }; Returns: boolean }
      is_group_member: {
        Args: { _group_id: string; _user_id: string }
        Returns: boolean
      }
      is_new_version_user: { Args: { _user_id: string }; Returns: boolean }
      is_profile_username_available: {
        Args: { candidate: string }
        Returns: boolean
      }
      is_under_18: { Args: { _user: string }; Returns: boolean }
      join_public_crew: { Args: { _group_id: string }; Returns: Json }
      leave_crew: { Args: { _group_id: string }; Returns: undefined }
      list_profile_follows: {
        Args: {
          direction: string
          page_offset?: number
          page_size?: number
          target: string
        }
        Returns: {
          avatar: string
          first_name: string
          id: string
          username: string
        }[]
      }
      lock_follow_pair: { Args: { _a: string; _b: string }; Returns: undefined }
      manage_redesign_crew: {
        Args: { _action: string; _group_id: string; _member_id: string }
        Returns: undefined
      }
      mark_feature_intro_seen: {
        Args: { intro_id: string }
        Returns: undefined
      }
      meal_without_numbers: { Args: { j: Json }; Returns: Json }
      merge_solo_into_partner: {
        Args: { _solo: string; _target: string; _user: string }
        Returns: undefined
      }
      pactara_author_id: { Args: Record<PropertyKey, never>; Returns: string }
      pactara_workout_name: {
        Args: { _fallback: string; _key: string }
        Returns: string
      }
      plan_active_count: { Args: { _plan_id: string }; Returns: number }
      plan_tags_for_check_ins: {
        Args: { _check_in_ids: string[] }
        Returns: {
          check_in_id: string
          day_number: number
          plan_name: string
          plan_slug: string
          week: number
        }[]
      }
      post_check_in_attempt: {
        Args: {
          _activity: string
          _attempt: string
          _date: string
          _groups: string[]
          _meal: string
          _mood: string
          _note: string
          _photo: string
          _share: boolean
        }
        Returns: {
          check_in_id: string
          counted: boolean
          crew_id: string
          is_new: boolean
        }[]
      }
      post_health_check_in: {
        Args: {
          _activity: string
          _date: string
          _groups: string[]
          _health: Json
          _mood: string
          _note: string
          _photo: string
        }
        Returns: {
          check_in_id: string
          crew_id: string
        }[]
      }
      post_solo_check_in_attempt: {
        Args: {
          _activity: string
          _attempt: string
          _date: string
          _meal: string
          _mood: string
          _note: string
          _photo: string
          _share: boolean
        }
        Returns: {
          check_in_id: string
          counted: boolean
          is_new: boolean
        }[]
      }
      prune_social_post_tags: { Args: { _post_id: string }; Returns: undefined }
      random_share_code: { Args: Record<PropertyKey, never>; Returns: string }
      referral_partner_earnings: {
        Args: { p_month_start: string; p_partner: string }
        Returns: {
          lifetime_cents: number
          month_cents: number
        }[]
      }
      refresh_pactara_workouts: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      release_meal_food_warm_run: {
        Args: { _lease: string }
        Returns: undefined
      }
      remove_follower: { Args: { follower: string }; Returns: undefined }
      remove_me_from_social_post: {
        Args: { _post_id: string }
        Returns: undefined
      }
      report_crew: {
        Args: { _details: string; _id: string; _reason: string }
        Returns: undefined
      }
      report_new_feed_comment: {
        Args: {
          _block: boolean
          _details: string
          _id: string
          _reason: string
        }
        Returns: undefined
      }
      report_new_home_post: {
        Args: {
          _block: boolean
          _details: string
          _id: string
          _reason: string
          _reported: string
        }
        Returns: undefined
      }
      request_crew_join: { Args: { _group_id: string }; Returns: Json }
      respond_follow_request: {
        Args: { accept: boolean; follower: string }
        Returns: Json
      }
      review_content_report: {
        Args: { _action: string; _id: string }
        Returns: undefined
      }
      safety_blocked_pairs: {
        Args: { _user_id: string }
        Returns: {
          user_id: string
        }[]
      }
      safety_pair_blocked: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      safety_visible: { Args: { _author: string }; Returns: boolean }
      save_my_plan_quiz: { Args: { answers: Json }; Returns: undefined }
      search_discover_people: { Args: { query_text: string }; Returns: Json }
      set_profile_privacy: { Args: { private: boolean }; Returns: undefined }
      set_social_post_audience: {
        Args: { _audience: string; _group_ids: string[]; _post_id: string }
        Returns: undefined
      }
      set_social_post_content: {
        Args: {
          _caption: string
          _credit_user_id: string
          _post_id: string
          _workout: Json
          _workout_id: string
          _workout_session_id: string
        }
        Returns: undefined
      }
      set_social_post_pin: {
        Args: { _pinned: boolean; _post_id: string }
        Returns: undefined
      }
      set_social_post_tags: {
        Args: { _post_id: string; _tags: string[] }
        Returns: undefined
      }
      shares_active_crew_with: {
        Args: { _a: string; _b: string }
        Returns: boolean
      }
      shares_group_with: { Args: { _a: string; _b: string }; Returns: boolean }
      start_next_pact: {
        Args: {
          _days_per_week: number
          _duration_days: number
          _group_id: string
          _start: string
        }
        Returns: string
      }
      start_quiz_plan: {
        Args: { _today: string; _user_id: string }
        Returns: boolean
      }
      stop_workout_match_announcement: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      submit_content_report: {
        Args: {
          _block: boolean
          _details: string
          _group: string
          _reason: string
          _reported: string
          _target: string
          _type: string
        }
        Returns: undefined
      }
      swap_public_crew_cover: {
        Args: {
          _expected: string
          _group: string
          _new: string
          _owner: string
        }
        Returns: boolean
      }
      text_has_blocked_words: { Args: { _t: string }; Returns: boolean }
      toggle_post_attachment: {
        Args: { _kind: string; _on: boolean; _post_id: string }
        Returns: string
      }
      training_split_days_valid: { Args: { _days: number[] }; Returns: boolean }
      unfollow_user: { Args: { target: string }; Returns: undefined }
      word_filter_normalize: { Args: { _t: string }; Returns: string }
      word_filter_term_pattern: { Args: { _term: string }; Returns: string }
      workout_cover_hash: { Args: { _workout_id: string }; Returns: number }
      workout_cover_key: {
        Args: { _equipment: string; _exercises: Json; _workout_id: string }
        Returns: string
      }
      workout_detail_for_check_in: {
        Args: { _check_in_id: string }
        Returns: Json
      }
      workout_match_announcement_candidates: {
        Args: { _announcement: string; _limit?: number; _now: string }
        Returns: {
          timezone: string
          user_id: string
        }[]
      }
      workout_snapshot_items: { Args: { _items: Json }; Returns: Json }
      workout_summaries_for_check_ins: {
        Args: { _check_in_ids: string[] }
        Returns: {
          check_in_id: string
          session_id: string
          summary: Json
          title: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
