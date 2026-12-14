export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      audit_logs: {
        Row: {
          action: string;
          actor_email: string | null;
          actor_id: string | null;
          created_at: string;
          id: number;
          new_data: Json | null;
          old_data: Json | null;
          record_id: string | null;
          table_name: string;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name: string;
        };
        Update: {
          action?: string;
          actor_email?: string | null;
          actor_id?: string | null;
          created_at?: string;
          id?: never;
          new_data?: Json | null;
          old_data?: Json | null;
          record_id?: string | null;
          table_name?: string;
        };
        Relationships: [];
      };
      customer_vehicles: {
        Row: {
          address: string;
          created_at: string;
          created_by: string | null;
          customer_name: string;
          ic_no: string | null;
          id: string;
          insurance_expiry: string | null;
          insurance_reminded_for: string | null;
          last_reminded_at: string | null;
          last_reminded_by: string | null;
          notes: string;
          phone: string;
          plate_key: string | null;
          plate_no: string;
          roadtax_expiry: string | null;
          roadtax_reminded_for: string | null;
          updated_at: string;
          whatsapp_consent: boolean;
        };
        ComputedFields: never;
        Insert: {
          address?: string;
          created_at?: string;
          created_by?: string | null;
          customer_name: string;
          ic_no?: string | null;
          id?: string;
          insurance_expiry?: string | null;
          insurance_reminded_for?: string | null;
          last_reminded_at?: string | null;
          last_reminded_by?: string | null;
          notes?: string;
          phone: string;
          plate_key?: never;
          plate_no: string;
          roadtax_expiry?: string | null;
          roadtax_reminded_for?: string | null;
          updated_at?: string;
          whatsapp_consent?: boolean;
        };
        Update: {
          address?: string;
          created_at?: string;
          created_by?: string | null;
          customer_name?: string;
          ic_no?: string | null;
          id?: string;
          insurance_expiry?: string | null;
          insurance_reminded_for?: string | null;
          last_reminded_at?: string | null;
          last_reminded_by?: string | null;
          notes?: string;
          phone?: string;
          plate_key?: never;
          plate_no?: string;
          roadtax_expiry?: string | null;
          roadtax_reminded_for?: string | null;
          updated_at?: string;
          whatsapp_consent?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "customer_vehicles_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "customer_vehicles_last_reminded_by_fkey";
            columns: ["last_reminded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      enquiry_events: {
        Row: {
          created_at: string;
          event_type: string;
          id: string;
          months: number | null;
          motorcycle_id: string | null;
          source: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event_type?: string;
          id?: string;
          months?: number | null;
          motorcycle_id?: string | null;
          source?: string;
        };
        Update: {
          created_at?: string;
          event_type?: string;
          id?: string;
          months?: number | null;
          motorcycle_id?: string | null;
          source?: string;
        };
        Relationships: [
          {
            foreignKeyName: "enquiry_events_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: false;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
        ];
      };
      financing_durations: {
        Row: {
          created_at: string;
          id: string;
          months: number;
          payment_factor: number | null;
          plan_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          months: number;
          payment_factor?: number | null;
          plan_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          months?: number;
          payment_factor?: number | null;
          plan_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "financing_durations_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "financing_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      financing_plans: {
        Row: {
          additional_fee_sen: number;
          annual_rate_percent: number;
          created_at: string;
          gift_package: string | null;
          id: string;
          is_active: boolean;
          is_featured: boolean;
          method: Database["public"]["Enums"]["financing_method"];
          name: string;
          notes: string;
          provider_group: string | null;
          provider_name: string;
          rounding_increment_sen: number;
          rounding_mode: Database["public"]["Enums"]["rounding_mode"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          additional_fee_sen?: number;
          annual_rate_percent?: number;
          created_at?: string;
          gift_package?: string | null;
          id?: string;
          is_active?: boolean;
          is_featured?: boolean;
          method?: Database["public"]["Enums"]["financing_method"];
          name: string;
          notes?: string;
          provider_group?: string | null;
          provider_name?: string;
          rounding_increment_sen?: number;
          rounding_mode?: Database["public"]["Enums"]["rounding_mode"];
          updated_at?: string;
        };
        Update: {
          additional_fee_sen?: number;
          annual_rate_percent?: number;
          created_at?: string;
          gift_package?: string | null;
          id?: string;
          is_active?: boolean;
          is_featured?: boolean;
          method?: Database["public"]["Enums"]["financing_method"];
          name?: string;
          notes?: string;
          provider_group?: string | null;
          provider_name?: string;
          rounding_increment_sen?: number;
          rounding_mode?: Database["public"]["Enums"]["rounding_mode"];
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "financing_plans_gift_package_fkey";
            columns: ["gift_package"];
            isOneToOne: false;
            referencedRelation: "gift_packages";
            referencedColumns: ["code"];
          },
        ];
      };
      financing_price_rules: {
        Row: {
          id: boolean;
          other_extra_sen: number;
          plan_b_extra_sen: number;
          plan_c_extra_sen: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          id?: boolean;
          other_extra_sen?: number;
          plan_b_extra_sen?: number;
          plan_c_extra_sen?: number;
          updated_at?: string;
        };
        Update: {
          id?: boolean;
          other_extra_sen?: number;
          plan_b_extra_sen?: number;
          plan_c_extra_sen?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      gift_items: {
        Row: {
          created_at: string;
          description: string;
          id: string;
          image_path: string | null;
          name: string;
          package_code: string;
          sort_order: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string;
          id?: string;
          image_path?: string | null;
          name: string;
          package_code: string;
          sort_order?: number;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string;
          id?: string;
          image_path?: string | null;
          name?: string;
          package_code?: string;
          sort_order?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "gift_items_package_code_fkey";
            columns: ["package_code"];
            isOneToOne: false;
            referencedRelation: "gift_packages";
            referencedColumns: ["code"];
          },
        ];
      };
      gift_packages: {
        Row: {
          code: string;
          poster_path: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          poster_path?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          code?: string;
          poster_path?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      import_errors: {
        Row: {
          created_at: string;
          field: string;
          id: string;
          job_id: string;
          message: string;
          row_number: number;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          field?: string;
          id?: string;
          job_id: string;
          message: string;
          row_number: number;
        };
        Update: {
          created_at?: string;
          field?: string;
          id?: string;
          job_id?: string;
          message?: string;
          row_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "import_errors_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "import_jobs";
            referencedColumns: ["id"];
          },
        ];
      };
      import_jobs: {
        Row: {
          committed_at: string | null;
          created_at: string;
          created_by: string | null;
          error_rows: number;
          file_name: string;
          id: string;
          inserted_count: number;
          mode: Database["public"]["Enums"]["import_mode"];
          rolled_back_at: string | null;
          skipped_count: number;
          status: Database["public"]["Enums"]["import_status"];
          total_rows: number;
          updated_count: number;
        };
        ComputedFields: never;
        Insert: {
          committed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          error_rows?: number;
          file_name: string;
          id?: string;
          inserted_count?: number;
          mode: Database["public"]["Enums"]["import_mode"];
          rolled_back_at?: string | null;
          skipped_count?: number;
          status?: Database["public"]["Enums"]["import_status"];
          total_rows?: number;
          updated_count?: number;
        };
        Update: {
          committed_at?: string | null;
          created_at?: string;
          created_by?: string | null;
          error_rows?: number;
          file_name?: string;
          id?: string;
          inserted_count?: number;
          mode?: Database["public"]["Enums"]["import_mode"];
          rolled_back_at?: string | null;
          skipped_count?: number;
          status?: Database["public"]["Enums"]["import_status"];
          total_rows?: number;
          updated_count?: number;
        };
        Relationships: [];
      };
      import_rows: {
        Row: {
          action: Database["public"]["Enums"]["import_action"] | null;
          after_updated_at: string | null;
          before_image: Json | null;
          data: NonNullable<Json>;
          has_errors: boolean;
          id: string;
          job_id: string;
          motorcycle_id: string | null;
          raw: NonNullable<Json>;
          row_number: number;
        };
        ComputedFields: never;
        Insert: {
          action?: Database["public"]["Enums"]["import_action"] | null;
          after_updated_at?: string | null;
          before_image?: Json | null;
          data: NonNullable<Json>;
          has_errors?: boolean;
          id?: string;
          job_id: string;
          motorcycle_id?: string | null;
          raw?: NonNullable<Json>;
          row_number: number;
        };
        Update: {
          action?: Database["public"]["Enums"]["import_action"] | null;
          after_updated_at?: string | null;
          before_image?: Json | null;
          data?: NonNullable<Json>;
          has_errors?: boolean;
          id?: string;
          job_id?: string;
          motorcycle_id?: string | null;
          raw?: NonNullable<Json>;
          row_number?: number;
        };
        Relationships: [
          {
            foreignKeyName: "import_rows_job_id_fkey";
            columns: ["job_id"];
            isOneToOne: false;
            referencedRelation: "import_jobs";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "import_rows_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: false;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
        ];
      };
      motorcycle_images: {
        Row: {
          alt_text: string;
          created_at: string;
          height: number | null;
          id: string;
          is_primary: boolean;
          motorcycle_id: string;
          sort_order: number;
          storage_path: string;
          width: number | null;
        };
        ComputedFields: never;
        Insert: {
          alt_text?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          is_primary?: boolean;
          motorcycle_id: string;
          sort_order?: number;
          storage_path: string;
          width?: number | null;
        };
        Update: {
          alt_text?: string;
          created_at?: string;
          height?: number | null;
          id?: string;
          is_primary?: boolean;
          motorcycle_id?: string;
          sort_order?: number;
          storage_path?: string;
          width?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: "motorcycle_images_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: false;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
        ];
      };
      motorcycle_prices: {
        Row: {
          created_at: string;
          motorcycle_id: string;
          selling_price_sen: number;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          motorcycle_id: string;
          selling_price_sen: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          created_at?: string;
          motorcycle_id?: string;
          selling_price_sen?: number;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "motorcycle_prices_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: true;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
        ];
      };
      motorcycle_specifications: {
        Row: {
          created_at: string;
          id: string;
          label: string;
          motorcycle_id: string;
          sort_order: number;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          label: string;
          motorcycle_id: string;
          sort_order?: number;
          value: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          label?: string;
          motorcycle_id?: string;
          sort_order?: number;
          value?: string;
        };
        Relationships: [
          {
            foreignKeyName: "motorcycle_specifications_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: false;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
        ];
      };
      motorcycles: {
        Row: {
          brand: string;
          cash_discount_sen: number;
          cash_final_sen: number | null;
          cash_price_sen: number | null;
          category: string;
          created_at: string;
          created_by: string | null;
          deposit_max_sen: number;
          deposit_min_sen: number;
          deposit_step_sen: number;
          description: string;
          display_order: number;
          financing_plan_id: string | null;
          id: string;
          insurance_max_sen: number | null;
          insurance_min_sen: number | null;
          is_active: boolean;
          model: string;
          preorder_wait: string | null;
          short_description: string;
          slug: string;
          stock_note: string | null;
          stock_status: Database["public"]["Enums"]["stock_status"] | null;
          updated_at: string;
          updated_by: string | null;
          whatsapp_message: string;
        };
        ComputedFields: never;
        Insert: {
          brand: string;
          cash_discount_sen?: number;
          cash_final_sen?: never;
          cash_price_sen?: number | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          deposit_max_sen?: number;
          deposit_min_sen?: number;
          deposit_step_sen?: number;
          description?: string;
          display_order?: number;
          financing_plan_id?: string | null;
          id?: string;
          insurance_max_sen?: number | null;
          insurance_min_sen?: number | null;
          is_active?: boolean;
          model: string;
          preorder_wait?: string | null;
          short_description?: string;
          slug: string;
          stock_note?: string | null;
          stock_status?: Database["public"]["Enums"]["stock_status"] | null;
          updated_at?: string;
          updated_by?: string | null;
          whatsapp_message?: string;
        };
        Update: {
          brand?: string;
          cash_discount_sen?: number;
          cash_final_sen?: never;
          cash_price_sen?: number | null;
          category?: string;
          created_at?: string;
          created_by?: string | null;
          deposit_max_sen?: number;
          deposit_min_sen?: number;
          deposit_step_sen?: number;
          description?: string;
          display_order?: number;
          financing_plan_id?: string | null;
          id?: string;
          insurance_max_sen?: number | null;
          insurance_min_sen?: number | null;
          is_active?: boolean;
          model?: string;
          preorder_wait?: string | null;
          short_description?: string;
          slug?: string;
          stock_note?: string | null;
          stock_status?: Database["public"]["Enums"]["stock_status"] | null;
          updated_at?: string;
          updated_by?: string | null;
          whatsapp_message?: string;
        };
        Relationships: [
          {
            foreignKeyName: "motorcycles_financing_plan_id_fkey";
            columns: ["financing_plan_id"];
            isOneToOne: false;
            referencedRelation: "financing_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          created_at: string;
          email: string;
          full_name: string;
          id: string;
          is_active: boolean;
          role: Database["public"]["Enums"]["admin_role"];
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          email: string;
          full_name?: string;
          id: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["admin_role"];
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          email?: string;
          full_name?: string;
          id?: string;
          is_active?: boolean;
          role?: Database["public"]["Enums"]["admin_role"];
          updated_at?: string;
        };
        Relationships: [];
      };
      promotion_motorcycles: {
        Row: {
          motorcycle_id: string;
          promotion_id: string;
        };
        ComputedFields: never;
        Insert: {
          motorcycle_id: string;
          promotion_id: string;
        };
        Update: {
          motorcycle_id?: string;
          promotion_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "promotion_motorcycles_motorcycle_id_fkey";
            columns: ["motorcycle_id"];
            isOneToOne: false;
            referencedRelation: "motorcycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "promotion_motorcycles_promotion_id_fkey";
            columns: ["promotion_id"];
            isOneToOne: false;
            referencedRelation: "promotions";
            referencedColumns: ["id"];
          },
        ];
      };
      promotions: {
        Row: {
          badge_label: string;
          created_at: string;
          description: string;
          display_order: number;
          ends_on: string | null;
          id: string;
          is_active: boolean;
          starts_on: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          badge_label?: string;
          created_at?: string;
          description?: string;
          display_order?: number;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          starts_on?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          badge_label?: string;
          created_at?: string;
          description?: string;
          display_order?: number;
          ends_on?: string | null;
          id?: string;
          is_active?: boolean;
          starts_on?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          hits: number;
          key: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          hits?: number;
          key: string;
          window_start: string;
        };
        Update: {
          hits?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      website_settings: {
        Row: {
          about_text: string;
          address: string;
          business_hours: string;
          business_name: string;
          company_registration: string;
          email: string;
          facebook_url: string;
          footer_text: string;
          hero_headline: string;
          hero_image_path: string;
          hero_subheadline: string;
          id: boolean;
          instagram_url: string;
          logo_path: string;
          maps_url: string;
          privacy_content: string;
          seo_description: string;
          terms_content: string;
          tiktok_url: string;
          updated_at: string;
          youtube_url: string;
        };
        ComputedFields: never;
        Insert: {
          about_text?: string;
          address?: string;
          business_hours?: string;
          business_name?: string;
          company_registration?: string;
          email?: string;
          facebook_url?: string;
          footer_text?: string;
          hero_headline?: string;
          hero_image_path?: string;
          hero_subheadline?: string;
          id?: boolean;
          instagram_url?: string;
          logo_path?: string;
          maps_url?: string;
          privacy_content?: string;
          seo_description?: string;
          terms_content?: string;
          tiktok_url?: string;
          updated_at?: string;
          youtube_url?: string;
        };
        Update: {
          about_text?: string;
          address?: string;
          business_hours?: string;
          business_name?: string;
          company_registration?: string;
          email?: string;
          facebook_url?: string;
          footer_text?: string;
          hero_headline?: string;
          hero_image_path?: string;
          hero_subheadline?: string;
          id?: boolean;
          instagram_url?: string;
          logo_path?: string;
          maps_url?: string;
          privacy_content?: string;
          seo_description?: string;
          terms_content?: string;
          tiktok_url?: string;
          updated_at?: string;
          youtube_url?: string;
        };
        Relationships: [];
      };
      whatsapp_settings: {
        Row: {
          country_code: string;
          cta_label: string;
          default_message: string;
          enquiry_cta_label: string;
          id: boolean;
          motorcycle_message: string;
          phone_number: string;
          reminder_days: number;
          reminder_message: string;
          show_floating_button: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          country_code?: string;
          cta_label?: string;
          default_message?: string;
          enquiry_cta_label?: string;
          id?: boolean;
          motorcycle_message?: string;
          phone_number?: string;
          reminder_days?: number;
          reminder_message?: string;
          show_floating_button?: boolean;
          updated_at?: string;
        };
        Update: {
          country_code?: string;
          cta_label?: string;
          default_message?: string;
          enquiry_cta_label?: string;
          id?: boolean;
          motorcycle_message?: string;
          phone_number?: string;
          reminder_days?: number;
          reminder_message?: string;
          show_floating_button?: boolean;
          updated_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      check_rate_limit: {
        Args: { p_key: string; p_limit: number; p_window_seconds: number };
        Returns: boolean;
      };
      commit_import: { Args: { p_job_id: string }; Returns: Json };
      current_admin_role: {
        Args: Record<PropertyKey, never>;
        Returns: Database["public"]["Enums"]["admin_role"];
      };
      financing_plan_is_active: { Args: { p_id: string }; Returns: boolean };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      is_owner: { Args: Record<PropertyKey, never>; Returns: boolean };
      motorcycle_is_active: { Args: { p_id: string }; Returns: boolean };
      promotion_is_live: { Args: { p_id: string }; Returns: boolean };
      reorder_motorcycles: { Args: { p_ids: string[] }; Returns: number };
      replace_specifications: {
        Args: { p_motorcycle_id: string; p_specs: Json };
        Returns: undefined;
      };
      rollback_import: { Args: { p_job_id: string }; Returns: Json };
      save_motorcycle_all: {
        Args: { p_content: Json; p_motorcycle_id: string; p_pricing?: Json; p_specs: Json };
        Returns: undefined;
      };
      save_motorcycle_pricing: {
        Args: {
          p_cash_discount_sen?: number;
          p_cash_price_sen?: number;
          p_deposit_max_sen: number;
          p_deposit_min_sen: number;
          p_deposit_step_sen: number;
          p_financing_plan_id: string;
          p_insurance_max_sen?: number;
          p_insurance_min_sen?: number;
          p_motorcycle_id: string;
          p_selling_price_sen: number;
        };
        Returns: undefined;
      };
      set_primary_image: { Args: { p_image_id: string }; Returns: undefined };
      today_myt: { Args: Record<PropertyKey, never>; Returns: string };
    };
    Enums: {
      admin_role: "owner" | "staff";
      financing_method: "flat_rate" | "payment_factor";
      import_action: "insert" | "update" | "skip";
      import_mode: "insert_only" | "update_only" | "upsert";
      import_status: "staged" | "committed" | "rolled_back" | "cancelled";
      rounding_mode: "nearest" | "up" | "down";
      stock_status: "ready_stock" | "pre_order" | "out_of_stock";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      admin_role: ["owner", "staff"],
      financing_method: ["flat_rate", "payment_factor"],
      import_action: ["insert", "update", "skip"],
      import_mode: ["insert_only", "update_only", "upsert"],
      import_status: ["staged", "committed", "rolled_back", "cancelled"],
      rounding_mode: ["nearest", "up", "down"],
      stock_status: ["ready_stock", "pre_order", "out_of_stock"],
    },
  },
} as const;
