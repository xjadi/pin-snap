export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string;
          bio: string;
          custom_traveler_id: string;
          date_of_birth: string;
          nationality: string;
          gender: "men" | "women" | "lgbtq" | "unspecified";
          travel_interests: string[];
          other_interests: string;
          created_at: string;
        };
        Insert: {
          id: string;
          display_name?: string;
          avatar_url?: string;
          bio?: string;
          custom_traveler_id?: string;
          date_of_birth?: string;
          nationality?: string;
          gender?: "men" | "women" | "lgbtq" | "unspecified";
          travel_interests?: string[];
          other_interests?: string;
        };
        Update: {
          id?: string;
          display_name?: string;
          avatar_url?: string;
          bio?: string;
          custom_traveler_id?: string;
          date_of_birth?: string;
          nationality?: string;
          gender?: "men" | "women" | "lgbtq" | "unspecified";
          travel_interests?: string[];
          other_interests?: string;
        };
        Relationships: [];
      };
      pins: {
        Row: {
          id: string;
          user_id: string;
          photo_url: string;
          photo_urls: string[];
          lat: number;
          lng: number;
          city: string;
          country: string;
          notes: string;
          created_at: string;
          title: string | null;
          visited_at: string | null;
          tags: string | null;
          is_hidden_gem: boolean;
          gem_tips: string[];
        };
        Insert: {
          id?: string;
          user_id: string;
          photo_url: string;
          photo_urls?: string[];
          lat: number;
          lng: number;
          city?: string;
          country?: string;
          notes?: string;
          title?: string | null;
          visited_at?: string | null;
          tags?: string | null;
          is_hidden_gem?: boolean;
          gem_tips?: string[];
        };
        Update: {
          id?: string;
          user_id?: string;
          photo_url?: string;
          photo_urls?: string[];
          lat?: number;
          lng?: number;
          city?: string;
          country?: string;
          notes?: string;
          title?: string | null;
          visited_at?: string | null;
          tags?: string | null;
          is_hidden_gem?: boolean;
          gem_tips?: string[];
        };
        Relationships: [
          {
            foreignKeyName: "pins_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      join_me_posts: {
        Row: {
          id: string;
          user_id: string;
          post_type: "share_cost" | "meetup";
          category: string;
          title: string;
          city: string;
          country: string;
          meeting_point: string;
          destination: string;
          lat: number;
          lng: number;
          start_date: string;
          end_date: string | null;
          schedule_note: string;
          details: string;
          total_cost: number | null;
          currency: string;
          max_spots: number | null;
          cost_tags: string[];
          vibe: string;
          bill_style: string;
          welcome_tags: string[];
          is_live_now: boolean;
          instant_join: boolean;
          live_chat_enabled: boolean;
          status: "open" | "closed";
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          post_type?: "share_cost" | "meetup";
          category?: string;
          title: string;
          city: string;
          country?: string;
          meeting_point?: string;
          destination?: string;
          lat: number;
          lng: number;
          start_date: string;
          end_date?: string | null;
          schedule_note?: string;
          details?: string;
          total_cost?: number | null;
          currency?: string;
          max_spots?: number | null;
          cost_tags?: string[];
          vibe?: string;
          bill_style?: string;
          welcome_tags?: string[];
          is_live_now?: boolean;
          instant_join?: boolean;
          live_chat_enabled?: boolean;
          status?: "open" | "closed";
        };
        Update: {
          id?: string;
          user_id?: string;
          post_type?: "share_cost" | "meetup";
          category?: string;
          title?: string;
          city?: string;
          country?: string;
          meeting_point?: string;
          destination?: string;
          lat?: number;
          lng?: number;
          start_date?: string;
          end_date?: string | null;
          schedule_note?: string;
          details?: string;
          total_cost?: number | null;
          currency?: string;
          max_spots?: number | null;
          cost_tags?: string[];
          vibe?: string;
          bill_style?: string;
          welcome_tags?: string[];
          is_live_now?: boolean;
          instant_join?: boolean;
          live_chat_enabled?: boolean;
          status?: "open" | "closed";
        };
        Relationships: [
          {
            foreignKeyName: "join_me_posts_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      join_me_replies: {
        Row: {
          id: string;
          post_id: string;
          user_id: string;
          body: string;
          intent: "join" | "reply";
          spots_requested: number;
          photo_url: string;
          reply_kind:
            | "message"
            | "join_request"
            | "location"
            | "photo"
            | "split_poll"
            | "system";
          created_at: string;
        };
        Insert: {
          id?: string;
          post_id: string;
          user_id: string;
          body: string;
          intent?: "join" | "reply";
          spots_requested?: number;
          photo_url?: string;
          reply_kind?:
            | "message"
            | "join_request"
            | "location"
            | "photo"
            | "split_poll"
            | "system";
        };
        Update: {
          id?: string;
          post_id?: string;
          user_id?: string;
          body?: string;
          intent?: "join" | "reply";
          spots_requested?: number;
          photo_url?: string;
          reply_kind?:
            | "message"
            | "join_request"
            | "location"
            | "photo"
            | "split_poll"
            | "system";
        };
        Relationships: [
          {
            foreignKeyName: "join_me_replies_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "join_me_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "join_me_replies_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      pinner_connections: {
        Row: {
          id: string;
          requester_id: string;
          recipient_id: string;
          status: "pending" | "accepted" | "declined";
          note: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          requester_id: string;
          recipient_id: string;
          status?: "pending" | "accepted" | "declined";
          note?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          requester_id?: string;
          recipient_id?: string;
          status?: "pending" | "accepted" | "declined";
          note?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pinner_connections_requester_id_fkey";
            columns: ["requester_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pinner_connections_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      saved_pins: {
        Row: {
          id: string;
          user_id: string;
          pin_id: string;
          saved_to_map: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          pin_id: string;
          saved_to_map?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          pin_id?: string;
          saved_to_map?: boolean;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "saved_pins_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "saved_pins_pin_id_fkey";
            columns: ["pin_id"];
            isOneToOne: false;
            referencedRelation: "pins";
            referencedColumns: ["id"];
          },
        ];
      };
      direct_messages: {
        Row: {
          id: string;
          sender_id: string;
          recipient_id: string;
          subject: string;
          body: string;
          channel: "mail" | "reply" | "live_chat";
          pin_id: string | null;
          read_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          sender_id: string;
          recipient_id: string;
          subject?: string;
          body: string;
          channel?: "mail" | "reply" | "live_chat";
          pin_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          sender_id?: string;
          recipient_id?: string;
          subject?: string;
          body?: string;
          channel?: "mail" | "reply" | "live_chat";
          pin_id?: string | null;
          read_at?: string | null;
          created_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "direct_messages_sender_id_fkey";
            columns: ["sender_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "direct_messages_recipient_id_fkey";
            columns: ["recipient_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "direct_messages_pin_id_fkey";
            columns: ["pin_id"];
            isOneToOne: false;
            referencedRelation: "pins";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: { [key: string]: never };
    Functions: { [key: string]: never };
    Enums: { [key: string]: never };
    CompositeTypes: { [key: string]: never };
  };
}