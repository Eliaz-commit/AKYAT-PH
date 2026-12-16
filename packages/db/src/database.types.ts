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
    PostgrestVersion: "14.18"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      app_config: {
        Row: {
          hold_minutes: number
          id: boolean
          max_party_size: number
          medical_retention_days: number
          payments_mode: string
        }
        ComputedFields: never
        Insert: {
          hold_minutes?: number
          id?: boolean
          max_party_size?: number
          medical_retention_days?: number
          payments_mode?: string
        }
        Update: {
          hold_minutes?: number
          id?: boolean
          max_party_size?: number
          medical_retention_days?: number
          payments_mode?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          detail: NonNullable<Json>
          id: number
          subject_id: string | null
          subject_table: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          subject_id?: string | null
          subject_table: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          detail?: NonNullable<Json>
          id?: never
          subject_id?: string | null
          subject_table?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blocks: {
        Row: {
          blocked_id: string
          blocker_id: string
          created_at: string
        }
        ComputedFields: never
        Insert: {
          blocked_id: string
          blocker_id?: string
          created_at?: string
        }
        Update: {
          blocked_id?: string
          blocker_id?: string
          created_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "blocks_blocked_id_fkey"
            columns: ["blocked_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "blocks_blocker_id_fkey"
            columns: ["blocker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      bookings: {
        Row: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          booker_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          checked_in_at?: string | null
          confirmed_at?: string | null
          consent_at: string
          created_at?: string
          expedition_id: string
          hold_expires_at?: string | null
          id?: string
          reference?: string
          seats: number
          status?: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at?: string
        }
        Update: {
          booker_id?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          checked_in_at?: string | null
          confirmed_at?: string | null
          consent_at?: string
          created_at?: string
          expedition_id?: string
          hold_expires_at?: string | null
          id?: string
          reference?: string
          seats?: number
          status?: Database["public"]["Enums"]["booking_status"]
          total_php?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_booker_id_fkey"
            columns: ["booker_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
        ]
      }
      clearances: {
        Row: {
          created_at: string
          file_path: string | null
          id: string
          kind: Database["public"]["Enums"]["clearance_kind"]
          note: string | null
          participant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["clearance_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_path?: string | null
          id?: string
          kind: Database["public"]["Enums"]["clearance_kind"]
          note?: string | null
          participant_id: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["clearance_status"]
          updated_at?: string
        }
        Update: {
          created_at?: string
          file_path?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["clearance_kind"]
          note?: string | null
          participant_id?: string
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["clearance_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "clearances_participant_id_fkey"
            columns: ["participant_id"]
            isOneToOne: false
            referencedRelation: "participants"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clearances_reviewed_by_fkey"
            columns: ["reviewed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      expeditions: {
        Row: {
          capacity: number
          created_at: string
          end_date: string
          id: string
          inclusions: string[]
          itinerary: NonNullable<Json>
          meeting_at: string | null
          meeting_point: string | null
          min_participants: number
          operator_id: string
          overdue_alerted_at: string | null
          price_php: number
          published_at: string | null
          return_by: string | null
          returned_at: string | null
          returned_by: string | null
          seats_taken: number
          start_date: string
          status: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          capacity: number
          created_at?: string
          end_date: string
          id?: string
          inclusions?: string[]
          itinerary?: NonNullable<Json>
          meeting_at?: string | null
          meeting_point?: string | null
          min_participants?: number
          operator_id: string
          overdue_alerted_at?: string | null
          price_php: number
          published_at?: string | null
          return_by?: string | null
          returned_at?: string | null
          returned_by?: string | null
          seats_taken?: number
          start_date: string
          status?: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_id: string
          updated_at?: string
        }
        Update: {
          capacity?: number
          created_at?: string
          end_date?: string
          id?: string
          inclusions?: string[]
          itinerary?: NonNullable<Json>
          meeting_at?: string | null
          meeting_point?: string | null
          min_participants?: number
          operator_id?: string
          overdue_alerted_at?: string | null
          price_php?: number
          published_at?: string | null
          return_by?: string | null
          returned_at?: string | null
          returned_by?: string | null
          seats_taken?: number
          start_date?: string
          status?: Database["public"]["Enums"]["expedition_status"]
          title?: string
          trail_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "expeditions_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expeditions_returned_by_fkey"
            columns: ["returned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expeditions_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
        ]
      }
      flora: {
        Row: {
          about: string | null
          blooms: string | null
          common_name: string | null
          created_at: string
          family: string
          habitat: string | null
          is_ph_endemic: boolean
          local_name: string | null
          plant_type: string | null
          scientific_name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          blooms?: string | null
          common_name?: string | null
          created_at?: string
          family: string
          habitat?: string | null
          is_ph_endemic?: boolean
          local_name?: string | null
          plant_type?: string | null
          scientific_name: string
          updated_at?: string
        }
        Update: {
          about?: string | null
          blooms?: string | null
          common_name?: string | null
          created_at?: string
          family?: string
          habitat?: string | null
          is_ph_endemic?: boolean
          local_name?: string | null
          plant_type?: string | null
          scientific_name?: string
          updated_at?: string
        }
        Relationships: []
      }
      follows: {
        Row: {
          created_at: string
          followee_id: string
          follower_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          followee_id: string
          follower_id?: string
        }
        Update: {
          created_at?: string
          followee_id?: string
          follower_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "follows_followee_id_fkey"
            columns: ["followee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "follows_follower_id_fkey"
            columns: ["follower_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          created_at: string
          group_id: string
          role: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          group_id: string
          role?: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          group_id?: string
          role?: string
          status?: string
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
          {
            foreignKeyName: "group_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      group_trips: {
        Row: {
          created_at: string
          expedition_id: string
          group_id: string
          pinned_by: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expedition_id: string
          group_id: string
          pinned_by?: string | null
        }
        Update: {
          created_at?: string
          expedition_id?: string
          group_id?: string
          pinned_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "group_trips_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_trips_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_trips_pinned_by_fkey"
            columns: ["pinned_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          about: string | null
          created_at: string
          created_by: string | null
          hidden_at: string | null
          hidden_reason: string | null
          home_region: string | null
          id: string
          is_verified: boolean
          join_policy: string
          member_count: number
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          about?: string | null
          created_at?: string
          created_by?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          home_region?: string | null
          id?: string
          is_verified?: boolean
          join_policy?: string
          member_count?: number
          name: string
          updated_at?: string
        }
        Update: {
          about?: string | null
          created_at?: string
          created_by?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          home_region?: string | null
          id?: string
          is_verified?: boolean
          join_policy?: string
          member_count?: number
          name?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "groups_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      guides: {
        Row: {
          accreditation_no: string | null
          app_code: string | null
          app_code_expires_at: string | null
          association: string | null
          created_at: string
          full_name: string
          id: string
          linked_at: string | null
          operator_id: string
          phone: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          accreditation_no?: string | null
          app_code?: string | null
          app_code_expires_at?: string | null
          association?: string | null
          created_at?: string
          full_name: string
          id?: string
          linked_at?: string | null
          operator_id: string
          phone?: string | null
          user_id?: string | null
        }
        Update: {
          accreditation_no?: string | null
          app_code?: string | null
          app_code_expires_at?: string | null
          association?: string | null
          created_at?: string
          full_name?: string
          id?: string
          linked_at?: string | null
          operator_id?: string
          phone?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "guides_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "guides_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          body: string | null
          created_at: string
          email_status: string
          emailed_at: string | null
          id: string
          kind: string
          link: string | null
          push_status: string
          pushed_at: string | null
          read_at: string | null
          title: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          body?: string | null
          created_at?: string
          email_status?: string
          emailed_at?: string | null
          id?: string
          kind: string
          link?: string | null
          push_status?: string
          pushed_at?: string | null
          read_at?: string | null
          title: string
          user_id: string
        }
        Update: {
          body?: string | null
          created_at?: string
          email_status?: string
          emailed_at?: string | null
          id?: string
          kind?: string
          link?: string | null
          push_status?: string
          pushed_at?: string | null
          read_at?: string | null
          title?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          operator_id: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["operator_member_role"]
          token: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          operator_id: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["operator_member_role"]
          token?: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          operator_id?: string
          revoked_at?: string | null
          role?: Database["public"]["Enums"]["operator_member_role"]
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "operator_invites_accepted_by_fkey"
            columns: ["accepted_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_invites_invited_by_fkey"
            columns: ["invited_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_invites_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_members: {
        Row: {
          created_at: string
          operator_id: string
          role: Database["public"]["Enums"]["operator_member_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          operator_id: string
          role?: Database["public"]["Enums"]["operator_member_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          operator_id?: string
          role?: Database["public"]["Enums"]["operator_member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "operator_members_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operator_terms: {
        Row: {
          commission_rate: number
          operator_id: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          commission_rate?: number
          operator_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          commission_rate?: number
          operator_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operator_terms_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: true
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operator_terms_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      operators: {
        Row: {
          business_registration_file: string | null
          business_registration_no: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          dot_accreditation_file: string | null
          dot_accreditation_no: string | null
          id: string
          mayors_permit_file: string | null
          mayors_permit_no: string | null
          name: string
          slug: string
          updated_at: string
          verification_status: Database["public"]["Enums"]["operator_verification"]
          verified_at: string | null
          verified_by: string | null
        }
        ComputedFields: never
        Insert: {
          business_registration_file?: string | null
          business_registration_no?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          dot_accreditation_file?: string | null
          dot_accreditation_no?: string | null
          id?: string
          mayors_permit_file?: string | null
          mayors_permit_no?: string | null
          name: string
          slug: string
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["operator_verification"]
          verified_at?: string | null
          verified_by?: string | null
        }
        Update: {
          business_registration_file?: string | null
          business_registration_no?: string | null
          contact_email?: string | null
          contact_phone?: string | null
          created_at?: string
          created_by?: string | null
          dot_accreditation_file?: string | null
          dot_accreditation_no?: string | null
          id?: string
          mayors_permit_file?: string | null
          mayors_permit_no?: string | null
          name?: string
          slug?: string
          updated_at?: string
          verification_status?: Database["public"]["Enums"]["operator_verification"]
          verified_at?: string | null
          verified_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "operators_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "operators_verified_by_fkey"
            columns: ["verified_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      participants: {
        Row: {
          birthdate: string
          booking_id: string
          created_at: string
          emergency_contact_name: string
          emergency_contact_phone: string
          full_name: string
          id: string
          is_booker: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          birthdate: string
          booking_id: string
          created_at?: string
          emergency_contact_name: string
          emergency_contact_phone: string
          full_name: string
          id?: string
          is_booker?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          birthdate?: string
          booking_id?: string
          created_at?: string
          emergency_contact_name?: string
          emergency_contact_phone?: string
          full_name?: string
          id?: string
          is_booker?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "participants_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      payments: {
        Row: {
          amount_php: number
          booking_id: string
          created_at: string
          id: string
          paid_at: string | null
          provider: string
          provider_ref: string
          refund_attempted_at: string | null
          refund_due_at: string | null
          refund_error: string | null
          refund_ref: string | null
          refunded_at: string | null
          status: Database["public"]["Enums"]["payment_status"]
        }
        ComputedFields: never
        Insert: {
          amount_php: number
          booking_id: string
          created_at?: string
          id?: string
          paid_at?: string | null
          provider: string
          provider_ref: string
          refund_attempted_at?: string | null
          refund_due_at?: string | null
          refund_error?: string | null
          refund_ref?: string | null
          refunded_at?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Update: {
          amount_php?: number
          booking_id?: string
          created_at?: string
          id?: string
          paid_at?: string | null
          provider?: string
          provider_ref?: string
          refund_attempted_at?: string | null
          refund_due_at?: string | null
          refund_error?: string | null
          refund_ref?: string | null
          refunded_at?: string | null
          status?: Database["public"]["Enums"]["payment_status"]
        }
        Relationships: [
          {
            foreignKeyName: "payments_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
        ]
      }
      payouts: {
        Row: {
          commission_php: number
          commission_rate: number
          created_at: string
          expedition_id: string
          gross_php: number
          hikers: number
          id: string
          net_php: number
          operator_id: string
          paid_at: string | null
          paid_by: string | null
          paid_reference: string | null
          status: Database["public"]["Enums"]["payout_status"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          commission_php: number
          commission_rate: number
          created_at?: string
          expedition_id: string
          gross_php: number
          hikers: number
          id?: string
          net_php: number
          operator_id: string
          paid_at?: string | null
          paid_by?: string | null
          paid_reference?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Update: {
          commission_php?: number
          commission_rate?: number
          created_at?: string
          expedition_id?: string
          gross_php?: number
          hikers?: number
          id?: string
          net_php?: number
          operator_id?: string
          paid_at?: string | null
          paid_by?: string | null
          paid_reference?: string | null
          status?: Database["public"]["Enums"]["payout_status"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "payouts_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: true
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payouts_paid_by_fkey"
            columns: ["paid_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      permit_events: {
        Row: {
          actor_id: string | null
          created_at: string
          from_stage: Database["public"]["Enums"]["permit_stage"] | null
          id: number
          note: string | null
          permit_id: string
          to_stage: Database["public"]["Enums"]["permit_stage"]
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["permit_stage"] | null
          id?: never
          note?: string | null
          permit_id: string
          to_stage: Database["public"]["Enums"]["permit_stage"]
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_stage?: Database["public"]["Enums"]["permit_stage"] | null
          id?: never
          note?: string | null
          permit_id?: string
          to_stage?: Database["public"]["Enums"]["permit_stage"]
        }
        Relationships: [
          {
            foreignKeyName: "permit_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permit_events_permit_id_fkey"
            columns: ["permit_id"]
            isOneToOne: false
            referencedRelation: "permits"
            referencedColumns: ["id"]
          },
        ]
      }
      permits: {
        Row: {
          cleared_at: string | null
          created_at: string
          expedition_id: string
          guide_id: string | null
          id: string
          lgu_ref: string | null
          pamb_ref: string | null
          rejected_reason: string | null
          stage: Database["public"]["Enums"]["permit_stage"]
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cleared_at?: string | null
          created_at?: string
          expedition_id: string
          guide_id?: string | null
          id?: string
          lgu_ref?: string | null
          pamb_ref?: string | null
          rejected_reason?: string | null
          stage?: Database["public"]["Enums"]["permit_stage"]
          updated_at?: string
        }
        Update: {
          cleared_at?: string | null
          created_at?: string
          expedition_id?: string
          guide_id?: string | null
          id?: string
          lgu_ref?: string | null
          pamb_ref?: string | null
          rejected_reason?: string | null
          stage?: Database["public"]["Enums"]["permit_stage"]
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "permits_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: true
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "permits_guide_id_fkey"
            columns: ["guide_id"]
            isOneToOne: false
            referencedRelation: "guides"
            referencedColumns: ["id"]
          },
        ]
      }
      plant_finds: {
        Row: {
          common_name: string | null
          created_at: string
          family: string | null
          id: string
          organ: string
          other_matches: NonNullable<Json>
          photo_path: string
          scientific_name: string
          score: number
          spotted_on: string
          trail_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          common_name?: string | null
          created_at?: string
          family?: string | null
          id?: string
          organ?: string
          other_matches?: NonNullable<Json>
          photo_path: string
          scientific_name: string
          score: number
          spotted_on?: string
          trail_id?: string | null
          user_id?: string
        }
        Update: {
          common_name?: string | null
          created_at?: string
          family?: string | null
          id?: string
          organ?: string
          other_matches?: NonNullable<Json>
          photo_path?: string
          scientific_name?: string
          score?: number
          spotted_on?: string
          trail_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_finds_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "plant_finds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      plant_id_usage: {
        Row: {
          count: number
          day: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          count?: number
          day: string
          user_id: string
        }
        Update: {
          count?: number
          day?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "plant_id_usage_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_comments: {
        Row: {
          author_id: string
          author_name: string
          body: string
          created_at: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          post_id: string
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string
          body: string
          created_at?: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          post_id: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          created_at?: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          post_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_comments_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_comments_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
        ]
      }
      post_likes: {
        Row: {
          created_at: string
          post_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          post_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_likes_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_likes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      post_reports: {
        Row: {
          created_at: string
          post_id: string
          reason: string
          reporter_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          post_id: string
          reason: string
          reporter_id: string
        }
        Update: {
          created_at?: string
          post_id?: string
          reason?: string
          reporter_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "post_reports_post_id_fkey"
            columns: ["post_id"]
            isOneToOne: false
            referencedRelation: "posts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "post_reports_reporter_id_fkey"
            columns: ["reporter_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      posts: {
        Row: {
          author_id: string
          author_name: string
          body: string
          booking_id: string | null
          comment_count: number
          created_at: string
          group_id: string | null
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          like_count: number
          photo_paths: string[]
          summited_on: string | null
          trail_id: string | null
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          author_id?: string
          author_name?: string
          body: string
          booking_id?: string | null
          comment_count?: number
          created_at?: string
          group_id?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          like_count?: number
          photo_paths?: string[]
          summited_on?: string | null
          trail_id?: string | null
          verified?: boolean
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string
          booking_id?: string | null
          comment_count?: number
          created_at?: string
          group_id?: string | null
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          like_count?: number
          photo_paths?: string[]
          summited_on?: string | null
          trail_id?: string | null
          verified?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "posts_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: false
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "posts_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          bio: string | null
          created_at: string
          email_notifications: boolean
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          full_name: string
          id: string
          is_admin: boolean
          phone: string | null
          show_climbs: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bio?: string | null
          created_at?: string
          email_notifications?: boolean
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          full_name?: string
          id: string
          is_admin?: boolean
          phone?: string | null
          show_climbs?: boolean
          updated_at?: string
        }
        Update: {
          bio?: string | null
          created_at?: string
          email_notifications?: boolean
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          full_name?: string
          id?: string
          is_admin?: boolean
          phone?: string | null
          show_climbs?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      push_tokens: {
        Row: {
          created_at: string
          platform: string
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          platform: string
          token: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          platform?: string
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_tokens_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          author_id: string
          author_name: string
          body: string | null
          booking_id: string
          created_at: string
          expedition_id: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          operator_id: string
          operator_reply: string | null
          rating: number
          replied_at: string | null
          replied_by: string | null
          trail_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          author_name: string
          body?: string | null
          booking_id: string
          created_at?: string
          expedition_id: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          operator_id: string
          operator_reply?: string | null
          rating: number
          replied_at?: string | null
          replied_by?: string | null
          trail_id: string
          updated_at?: string
        }
        Update: {
          author_id?: string
          author_name?: string
          body?: string | null
          booking_id?: string
          created_at?: string
          expedition_id?: string
          hidden_at?: string | null
          hidden_reason?: string | null
          id?: string
          operator_id?: string
          operator_reply?: string | null
          rating?: number
          replied_at?: string | null
          replied_by?: string | null
          trail_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_author_id_fkey"
            columns: ["author_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_expedition_id_fkey"
            columns: ["expedition_id"]
            isOneToOne: false
            referencedRelation: "expeditions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_operator_id_fkey"
            columns: ["operator_id"]
            isOneToOne: false
            referencedRelation: "operators"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_replied_by_fkey"
            columns: ["replied_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_trails: {
        Row: {
          created_at: string
          trail_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          trail_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          trail_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_trails_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_trails_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      trails: {
        Row: {
          created_at: string
          difficulty: number
          elevation_profile: NonNullable<Json>
          hours_to_summit: string | null
          id: string
          is_published: boolean
          masl: number
          mountain: string
          municipality: string | null
          name: string
          photo_path: string | null
          province: string
          region: string
          route: unknown
          slug: string
          source_url: string | null
          status: Database["public"]["Enums"]["trail_status"]
          summary: string | null
          summit: unknown
          summit_lat: number | null
          summit_lng: number | null
          trail_class: string | null
          typical_days: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          difficulty: number
          elevation_profile?: NonNullable<Json>
          hours_to_summit?: string | null
          id?: string
          is_published?: boolean
          masl: number
          mountain: string
          municipality?: string | null
          name: string
          photo_path?: string | null
          province: string
          region: string
          route?: unknown
          slug: string
          source_url?: string | null
          status?: Database["public"]["Enums"]["trail_status"]
          summary?: string | null
          summit?: unknown
          summit_lat?: never
          summit_lng?: never
          trail_class?: string | null
          typical_days?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          difficulty?: number
          elevation_profile?: NonNullable<Json>
          hours_to_summit?: string | null
          id?: string
          is_published?: boolean
          masl?: number
          mountain?: string
          municipality?: string | null
          name?: string
          photo_path?: string | null
          province?: string
          region?: string
          route?: unknown
          slug?: string
          source_url?: string | null
          status?: Database["public"]["Enums"]["trail_status"]
          summary?: string | null
          summit?: unknown
          summit_lat?: never
          summit_lng?: never
          trail_class?: string | null
          typical_days?: number
          updated_at?: string
        }
        Relationships: []
      }
      waypoints: {
        Row: {
          elevation_m: number | null
          id: string
          kind: Database["public"]["Enums"]["waypoint_kind"]
          km_from_start: number | null
          location: unknown
          name: string
          sort_order: number
          trail_id: string
        }
        ComputedFields: never
        Insert: {
          elevation_m?: number | null
          id?: string
          kind: Database["public"]["Enums"]["waypoint_kind"]
          km_from_start?: number | null
          location?: unknown
          name: string
          sort_order?: number
          trail_id: string
        }
        Update: {
          elevation_m?: number | null
          id?: string
          kind?: Database["public"]["Enums"]["waypoint_kind"]
          km_from_start?: number | null
          location?: unknown
          name?: string
          sort_order?: number
          trail_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waypoints_trail_id_fkey"
            columns: ["trail_id"]
            isOneToOne: false
            referencedRelation: "trails"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      _cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      _cancel_expedition: {
        Args: { p_expedition_id: string; p_reason: string }
        Returns: undefined
      }
      _create_payout: { Args: { p_expedition_id: string }; Returns: undefined }
      accept_operator_invite: { Args: { p_token: string }; Returns: string }
      account_deletion_blockers: {
        Args: Record<PropertyKey, never>
        Returns: {
          label: string
          reason: string
          ref: string
        }[]
      }
      admin_cancel_booking: {
        Args: { p_booking_id: string; p_reason: string }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      advance_permit: {
        Args: {
          p_expedition_id: string
          p_guide_id?: string
          p_note?: string
          p_ref?: string
          p_to_stage: Database["public"]["Enums"]["permit_stage"]
        }
        Returns: {
          cleared_at: string | null
          created_at: string
          expedition_id: string
          guide_id: string | null
          id: string
          lgu_ref: string | null
          pamb_ref: string | null
          rejected_reason: string | null
          stage: Database["public"]["Enums"]["permit_stage"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "permits"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      alert_overdue_trips: { Args: Record<PropertyKey, never>; Returns: number }
      can_manage_booking: { Args: { p_booking_id: string }; Returns: boolean }
      can_manage_expedition: {
        Args: { p_expedition_id: string }
        Returns: boolean
      }
      can_read_medical_file: { Args: { p_name: string }; Returns: boolean }
      can_view_participant: {
        Args: { p_participant_id: string }
        Returns: boolean
      }
      can_view_permit: { Args: { p_permit_id: string }; Returns: boolean }
      can_write_medical_file: { Args: { p_name: string }; Returns: boolean }
      cancel_booking: {
        Args: { p_booking_id: string; p_reason?: string }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      cancel_expedition: {
        Args: { p_expedition_id: string; p_reason: string }
        Returns: {
          capacity: number
          created_at: string
          end_date: string
          id: string
          inclusions: string[]
          itinerary: NonNullable<Json>
          meeting_at: string | null
          meeting_point: string | null
          min_participants: number
          operator_id: string
          overdue_alerted_at: string | null
          price_php: number
          published_at: string | null
          return_by: string | null
          returned_at: string | null
          returned_by: string | null
          seats_taken: number
          start_date: string
          status: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      check_in_booking: {
        Args: { p_booking_id: string }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      claim_guide_code: {
        Args: { p_code: string }
        Returns: {
          guide_id: string
          operator_name: string
        }[]
      }
      claim_notification_emails: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          email: string
          full_name: string
          id: string
          link: string
          title: string
        }[]
      }
      claim_notification_pushes: {
        Args: { p_limit?: number }
        Returns: {
          body: string
          id: string
          link: string
          title: string
          tokens: string[]
        }[]
      }
      claim_paymongo_refunds: {
        Args: { p_limit?: number }
        Returns: {
          amount_php: number
          id: string
          payment_ref: string
        }[]
      }
      claim_plant_identification: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      clear_purged_medical_paths: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      complete_finished_expeditions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      confirm_booking_payment: {
        Args: {
          p_amount_php: number
          p_booking_id: string
          p_provider: string
          p_provider_ref: string
        }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_group: {
        Args: {
          p_about?: string
          p_home_region?: string
          p_join_policy?: string
          p_name: string
        }
        Returns: string
      }
      create_guide_code: {
        Args: { p_guide_id: string }
        Returns: {
          accreditation_no: string | null
          app_code: string | null
          app_code_expires_at: string | null
          association: string | null
          created_at: string
          full_name: string
          id: string
          linked_at: string | null
          operator_id: string
          phone: string | null
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "guides"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_operator_invite: {
        Args: {
          p_email: string
          p_operator_id: string
          p_role?: Database["public"]["Enums"]["operator_member_role"]
        }
        Returns: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          operator_id: string
          revoked_at: string | null
          role: Database["public"]["Enums"]["operator_member_role"]
          token: string
        }
        SetofOptions: {
          from: "*"
          to: "operator_invites"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      delete_group: { Args: { p_group: string }; Returns: undefined }
      delete_my_account: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      expire_holds: { Args: Record<PropertyKey, never>; Returns: number }
      finish_notification_emails: {
        Args: { p_failed?: string[]; p_sent: string[]; p_skipped?: string[] }
        Returns: undefined
      }
      finish_notification_pushes: {
        Args: {
          p_dead_tokens?: string[]
          p_failed?: string[]
          p_sent: string[]
        }
        Returns: undefined
      }
      group_detail: { Args: { p_group: string }; Returns: Json }
      guide_manifest: {
        Args: { p_expedition_id: string }
        Returns: {
          age: number
          booking_id: string
          booking_status: Database["public"]["Enums"]["booking_status"]
          checked_in_at: string
          emergency_contact_name: string
          emergency_contact_phone: string
          fees: Database["public"]["Enums"]["clearance_status"]
          full_name: string
          is_booker: boolean
          medical: Database["public"]["Enums"]["clearance_status"]
          orientation: Database["public"]["Enums"]["clearance_status"]
          participant_id: string
          phone: string
          reference: string
          seats: number
        }[]
      }
      guide_trips: {
        Args: Record<PropertyKey, never>
        Returns: {
          checked_in: number
          end_date: string
          expedition_id: string
          hikers: number
          meeting_at: string
          meeting_point: string
          operator_name: string
          permit_stage: Database["public"]["Enums"]["permit_stage"]
          start_date: string
          status: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_masl: number
          trail_name: string
          trail_slug: string
        }[]
      }
      has_booking_on: { Args: { p_expedition_id: string }; Returns: boolean }
      hold_seats: {
        Args: {
          p_consent: boolean
          p_expedition_id: string
          p_participants: Json
        }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_blocked_by: { Args: { p_user: string }; Returns: boolean }
      is_group_member: {
        Args: { p_group: string; p_managers_only?: boolean }
        Returns: boolean
      }
      is_operator_member: { Args: { p_operator_id: string }; Returns: boolean }
      is_operator_owner: { Args: { p_operator_id: string }; Returns: boolean }
      is_trip_guide: { Args: { p_expedition_id: string }; Returns: boolean }
      join_group: { Args: { p_group: string }; Returns: string }
      leave_group: { Args: { p_group: string }; Returns: undefined }
      list_expired_medical_files: {
        Args: { p_limit?: number }
        Returns: string[]
      }
      manila_today: { Args: Record<PropertyKey, never>; Returns: string }
      mark_group_returned: {
        Args: { p_expedition: string; p_returned?: boolean }
        Returns: {
          capacity: number
          created_at: string
          end_date: string
          id: string
          inclusions: string[]
          itinerary: NonNullable<Json>
          meeting_at: string | null
          meeting_point: string | null
          min_participants: number
          operator_id: string
          overdue_alerted_at: string | null
          price_php: number
          published_at: string | null
          return_by: string | null
          returned_at: string | null
          returned_by: string | null
          seats_taken: number
          start_date: string
          status: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "expeditions"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      mark_notifications_read: { Args: { p_ids?: string[] }; Returns: number }
      mark_payout_paid: {
        Args: { p_payout_id: string; p_reference: string }
        Returns: {
          commission_php: number
          commission_rate: number
          created_at: string
          expedition_id: string
          gross_php: number
          hikers: number
          id: string
          net_php: number
          operator_id: string
          paid_at: string | null
          paid_by: string | null
          paid_reference: string | null
          status: Database["public"]["Enums"]["payout_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "payouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      medical_files_on_hold: {
        Args: { p_participant_id: string }
        Returns: boolean
      }
      mock_pay: {
        Args: { p_booking_id: string }
        Returns: {
          booker_id: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          checked_in_at: string | null
          confirmed_at: string | null
          consent_at: string
          created_at: string
          expedition_id: string
          hold_expires_at: string | null
          id: string
          reference: string
          seats: number
          status: Database["public"]["Enums"]["booking_status"]
          total_php: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "bookings"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      moderate_comment: {
        Args: { p_comment: string; p_hide: boolean; p_reason?: string }
        Returns: undefined
      }
      moderate_group: {
        Args: {
          p_group: string
          p_hide: boolean
          p_reason?: string
          p_verified: boolean
        }
        Returns: undefined
      }
      moderate_post: {
        Args: { p_hide: boolean; p_post: string; p_reason?: string }
        Returns: undefined
      }
      moderate_review: {
        Args: { p_hide: boolean; p_reason?: string; p_review_id: string }
        Returns: {
          author_id: string
          author_name: string
          body: string | null
          booking_id: string
          created_at: string
          expedition_id: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          operator_id: string
          operator_reply: string | null
          rating: number
          replied_at: string | null
          replied_by: string | null
          trail_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      new_booking_reference: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      new_guide_code: { Args: Record<PropertyKey, never>; Returns: string }
      notify: {
        Args: {
          p_body: string
          p_kind: string
          p_link: string
          p_skip_actor?: boolean
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      notify_in_app: {
        Args: {
          p_body: string
          p_kind: string
          p_link: string
          p_title: string
          p_user: string
        }
        Returns: undefined
      }
      notify_operator: {
        Args: {
          p_body: string
          p_kind: string
          p_link: string
          p_operator: string
          p_owners_only?: boolean
          p_title: string
        }
        Returns: undefined
      }
      notify_trip_watchers: {
        Args: {
          p_body: string
          p_expedition: string
          p_kind: string
          p_title: string
        }
        Returns: undefined
      }
      operator_is_verified: {
        Args: { p_operator_id: string }
        Returns: boolean
      }
      operator_of_document: { Args: { p_name: string }; Returns: string }
      operator_team: {
        Args: { p_operator_id: string }
        Returns: {
          email: string
          full_name: string
          joined_at: string
          role: Database["public"]["Enums"]["operator_member_role"]
          user_id: string
        }[]
      }
      operator_trip_stats: {
        Args: { p_from?: string; p_operator_id: string; p_to?: string }
        Returns: {
          avg_rating: number
          cancelled_after_paying: number
          cancelled_bookings: number
          capacity: number
          checked_in_seats: number
          end_date: string
          expedition_id: string
          expired_holds: number
          gross_php: number
          paid_bookings: number
          paid_ever: number
          paid_seats: number
          price_php: number
          refunded_php: number
          requirements_total: number
          requirements_verified: number
          resolved_holds: number
          review_count: number
          start_date: string
          status: Database["public"]["Enums"]["expedition_status"]
          title: string
          trail_name: string
          trail_slug: string
        }[]
      }
      owns_booking: { Args: { p_booking_id: string }; Returns: boolean }
      parse_medical_path: {
        Args: { p_name: string }
        Returns: Record<string, unknown>
      }
      payable_booking: {
        Args: { p_booking_id: string }
        Returns: {
          amount_php: number
          booking_reference: string
          party_size: number
          trail: string
          trip: string
        }[]
      }
      pin_group_trip: {
        Args: { p_expedition: string; p_group: string; p_pin?: boolean }
        Returns: undefined
      }
      preview_operator_invite: {
        Args: { p_token: string }
        Returns: {
          email: string
          expires_at: string
          operator_name: string
          role: Database["public"]["Enums"]["operator_member_role"]
          status: string
        }[]
      }
      public_profile: { Args: { p_user: string }; Returns: Json }
      record_paymongo_payment: {
        Args: {
          p_amount_php: number
          p_booking_id: string
          p_payment_ref: string
        }
        Returns: string
      }
      record_paymongo_refund: {
        Args: {
          p_error?: string
          p_payment_ref: string
          p_refund_ref?: string
          p_status: string
        }
        Returns: undefined
      }
      register_push_token: {
        Args: { p_platform: string; p_token: string }
        Returns: undefined
      }
      remove_operator_member: {
        Args: { p_operator_id: string; p_user_id: string }
        Returns: undefined
      }
      reply_to_review: {
        Args: { p_reply: string; p_review_id: string }
        Returns: {
          author_id: string
          author_name: string
          body: string | null
          booking_id: string
          created_at: string
          expedition_id: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          operator_id: string
          operator_reply: string | null
          rating: number
          replied_at: string | null
          replied_by: string | null
          trail_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      report_post: {
        Args: { p_post: string; p_reason: string }
        Returns: undefined
      }
      request_medical_purge: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_notification_emails: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_notification_pushes: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      request_paymongo_refunds: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      review_author_name: { Args: { p_full_name: string }; Returns: string }
      review_clearance: {
        Args: {
          p_clearance_id: string
          p_note?: string
          p_status: Database["public"]["Enums"]["clearance_status"]
        }
        Returns: {
          created_at: string
          file_path: string | null
          id: string
          kind: Database["public"]["Enums"]["clearance_kind"]
          note: string | null
          participant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["clearance_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "clearances"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      review_group_request: {
        Args: { p_approve: boolean; p_group: string; p_user: string }
        Returns: undefined
      }
      revoke_guide_access: { Args: { p_guide_id: string }; Returns: undefined }
      revoke_operator_invite: {
        Args: { p_invite_id: string }
        Returns: undefined
      }
      set_operator_commission: {
        Args: { p_operator_id: string; p_rate: number }
        Returns: {
          commission_rate: number
          operator_id: string
          updated_at: string
          updated_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "operator_terms"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      set_operator_member_role: {
        Args: {
          p_operator_id: string
          p_role: Database["public"]["Enums"]["operator_member_role"]
          p_user_id: string
        }
        Returns: undefined
      }
      submit_medical_clearance: {
        Args: { p_file_path: string; p_participant_id: string }
        Returns: {
          created_at: string
          file_path: string | null
          id: string
          kind: Database["public"]["Enums"]["clearance_kind"]
          note: string | null
          participant_id: string
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["clearance_status"]
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "clearances"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      submit_review: {
        Args: { p_body?: string; p_booking_id: string; p_rating: number }
        Returns: {
          author_id: string
          author_name: string
          body: string | null
          booking_id: string
          created_at: string
          expedition_id: string
          hidden_at: string | null
          hidden_reason: string | null
          id: string
          operator_id: string
          operator_reply: string | null
          rating: number
          replied_at: string | null
          replied_by: string | null
          trail_id: string
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      trip_return_deadline: {
        Args: { p_end_date: string; p_return_by: string }
        Returns: string
      }
      trip_return_status: {
        Args: { p_expedition: string }
        Returns: {
          checked_in: number
          overdue_alerted_at: string
          return_deadline: string
          returned_at: string
        }[]
      }
      unregister_push_token: { Args: { p_token: string }; Returns: undefined }
      update_group: {
        Args: {
          p_about: string
          p_group: string
          p_home_region: string
          p_join_policy: string
          p_name: string
        }
        Returns: undefined
      }
      verify_operator: {
        Args: {
          p_note?: string
          p_operator_id: string
          p_status: Database["public"]["Enums"]["operator_verification"]
        }
        Returns: {
          business_registration_file: string | null
          business_registration_no: string | null
          contact_email: string | null
          contact_phone: string | null
          created_at: string
          created_by: string | null
          dot_accreditation_file: string | null
          dot_accreditation_no: string | null
          id: string
          mayors_permit_file: string | null
          mayors_permit_no: string | null
          name: string
          slug: string
          updated_at: string
          verification_status: Database["public"]["Enums"]["operator_verification"]
          verified_at: string | null
          verified_by: string | null
        }
        SetofOptions: {
          from: "*"
          to: "operators"
          isOneToOne: true
          isSetofReturn: false
        }
      }
    }
    Enums: {
      booking_status:
        | "held"
        | "confirmed"
        | "checked_in"
        | "completed"
        | "expired"
        | "cancelled"
        | "refunded"
      clearance_kind: "medical" | "orientation" | "fees"
      clearance_status: "missing" | "submitted" | "verified" | "rejected"
      expedition_status: "draft" | "published" | "cancelled" | "completed"
      operator_member_role: "owner" | "staff"
      operator_verification: "pending" | "verified" | "rejected" | "suspended"
      payment_status: "pending" | "succeeded" | "failed" | "refunded"
      payout_status: "pending" | "paid"
      permit_stage:
        | "lgu_pending"
        | "pamb_pending"
        | "guide_pending"
        | "cleared"
        | "rejected"
      trail_status: "open" | "restricted" | "closed"
      waypoint_kind:
        | "jump_off"
        | "ranger_station"
        | "camp"
        | "water"
        | "summit"
        | "viewpoint"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      booking_status: [
        "held",
        "confirmed",
        "checked_in",
        "completed",
        "expired",
        "cancelled",
        "refunded",
      ],
      clearance_kind: ["medical", "orientation", "fees"],
      clearance_status: ["missing", "submitted", "verified", "rejected"],
      expedition_status: ["draft", "published", "cancelled", "completed"],
      operator_member_role: ["owner", "staff"],
      operator_verification: ["pending", "verified", "rejected", "suspended"],
      payment_status: ["pending", "succeeded", "failed", "refunded"],
      payout_status: ["pending", "paid"],
      permit_stage: [
        "lgu_pending",
        "pamb_pending",
        "guide_pending",
        "cleared",
        "rejected",
      ],
      trail_status: ["open", "restricted", "closed"],
      waypoint_kind: [
        "jump_off",
        "ranger_station",
        "camp",
        "water",
        "summit",
        "viewpoint",
      ],
    },
  },
} as const
