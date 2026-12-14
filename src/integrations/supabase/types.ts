
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "admin_unlocks": {
                  Row: {
                    "expires_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "expires_at": string,"user_id": string
                  }
                  Update: {
                    "expires_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cart_items": {
                  Row: {
                    "quantity": number,"updated_at": string,"user_id": string,"variant_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "quantity"?: number,"updated_at"?: string,"user_id": string,"variant_id": string
                  }
                  Update: {
                    "quantity"?: number,"updated_at"?: string,"user_id"?: string,"variant_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cart_items_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"discounts": {
                  Row: {
                    "order_id": string | null,"percent": number,"used_at": string | null,"user_id": string,"won_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "order_id"?: string | null,"percent": number,"used_at"?: string | null,"user_id": string,"won_at"?: string
                  }
                  Update: {
                    "order_id"?: string | null,"percent"?: number,"used_at"?: string | null,"user_id"?: string,"won_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"finance_cache": {
                  Row: {
                    "data": NonNullable<Json>,"fetched_at": string,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "data": NonNullable<Json>,"fetched_at"?: string,"id"?: number
                  }
                  Update: {
                    "data"?: NonNullable<Json>,"fetched_at"?: string,"id"?: number
                  }
                  Relationships: [
                    
                  ]
                },"idea_votes": {
                  Row: {
                    "created_at": string,"id": string,"idea_id": string,"user_id": string,"vote": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"idea_id": string,"user_id": string,"vote": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"idea_id"?: string,"user_id"?: string,"vote"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "idea_votes_idea_id_fkey"
      columns: ["idea_id"]
isOneToOne: false
      referencedRelation: "idee_di_merda"
      referencedColumns: ["id"]
    }
                  ]
                },"idee_di_merda": {
                  Row: {
                    "author": string,"created_at": string,"id": string,"idea_text": string,"rank": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author": string,"created_at"?: string,"id"?: string,"idea_text": string,"rank": number
                  }
                  Update: {
                    "author"?: string,"created_at"?: string,"id"?: string,"idea_text"?: string,"rank"?: number
                  }
                  Relationships: [
                    
                  ]
                },"inventory_movements": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"note": string | null,"order_id": string | null,"product_title": string | null,"quantity_change": number,"reason": string,"size": string | null,"stock_after": number | null,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string | null,"product_title"?: string | null,"quantity_change": number,"reason": string,"size"?: string | null,"stock_after"?: number | null,"variant_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"order_id"?: string | null,"product_title"?: string | null,"quantity_change"?: number,"reason"?: string,"size"?: string | null,"stock_after"?: number | null,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "inventory_movements_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "inventory_movements_variant_id_fkey"
      columns: ["variant_id"]
isOneToOne: false
      referencedRelation: "product_variants"
      referencedColumns: ["id"]
    }
                  ]
                },"leaderboard": {
                  Row: {
                    "created_at": string,"id": string,"player_name": string,"score": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"player_name": string,"score"?: number,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"player_name"?: string,"score"?: number,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"login_events": {
                  Row: {
                    "created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"order_items": {
                  Row: {
                    "id": string,"order_id": string,"product_id": string | null,"quantity": number,"size": string,"title": string,"unit_cents": number,"variant_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"order_id": string,"product_id"?: string | null,"quantity": number,"size": string,"title": string,"unit_cents": number,"variant_id"?: string | null
                  }
                  Update: {
                    "id"?: string,"order_id"?: string,"product_id"?: string | null,"quantity"?: number,"size"?: string,"title"?: string,"unit_cents"?: number,"variant_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "order_items_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "orders"
      referencedColumns: ["id"]
    }
                  ]
                },"orders": {
                  Row: {
                    "address_line": string,"admin_note": string | null,"amount_paid_cents": number | null,"attention_reason": string | null,"carrier": string | null,"city": string,"country": string,"created_at": string,"discount_cents": number,"email": string,"first_name": string,"fulfillment_status": string,"id": string,"last_name": string,"livemode": boolean | null,"notes": string | null,"order_number": number,"paid_at": string | null,"phone": string | null,"postal_code": string,"province": string | null,"refunded_cents": number,"restocked_at": string | null,"shipped_at": string | null,"shipping_cents": number,"status": string,"stripe_payment_intent": string | null,"stripe_session_id": string | null,"subtotal_cents": number,"total_cents": number,"tracking_number": string | null,"updated_at": string,"user_id": string,"_order_net_cents": number | null
                  }
                  ComputedFields: "_order_net_cents"
                  Insert: {
                    "address_line": string,"admin_note"?: string | null,"amount_paid_cents"?: number | null,"attention_reason"?: string | null,"carrier"?: string | null,"city": string,"country"?: string,"created_at"?: string,"discount_cents"?: number,"email": string,"first_name": string,"fulfillment_status"?: string,"id"?: string,"last_name": string,"livemode"?: boolean | null,"notes"?: string | null,"order_number"?: number,"paid_at"?: string | null,"phone"?: string | null,"postal_code": string,"province"?: string | null,"refunded_cents"?: number,"restocked_at"?: string | null,"shipped_at"?: string | null,"shipping_cents"?: number,"status"?: string,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"subtotal_cents": number,"total_cents": number,"tracking_number"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "address_line"?: string,"admin_note"?: string | null,"amount_paid_cents"?: number | null,"attention_reason"?: string | null,"carrier"?: string | null,"city"?: string,"country"?: string,"created_at"?: string,"discount_cents"?: number,"email"?: string,"first_name"?: string,"fulfillment_status"?: string,"id"?: string,"last_name"?: string,"livemode"?: boolean | null,"notes"?: string | null,"order_number"?: number,"paid_at"?: string | null,"phone"?: string | null,"postal_code"?: string,"province"?: string | null,"refunded_cents"?: number,"restocked_at"?: string | null,"shipped_at"?: string | null,"shipping_cents"?: number,"status"?: string,"stripe_payment_intent"?: string | null,"stripe_session_id"?: string | null,"subtotal_cents"?: number,"total_cents"?: number,"tracking_number"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"product_images": {
                  Row: {
                    "alt": string | null,"height": number | null,"id": string,"position": number,"product_id": string,"storage_path": string | null,"thumb_path": string | null,"thumb_url": string | null,"url": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt"?: string | null,"height"?: number | null,"id"?: string,"position"?: number,"product_id": string,"storage_path"?: string | null,"thumb_path"?: string | null,"thumb_url"?: string | null,"url": string,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string | null,"height"?: number | null,"id"?: string,"position"?: number,"product_id"?: string,"storage_path"?: string | null,"thumb_path"?: string | null,"thumb_url"?: string | null,"url"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_images_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"product_variants": {
                  Row: {
                    "id": string,"position": number,"product_id": string,"size": string,"sku": string | null,"stock": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"position"?: number,"product_id": string,"size": string,"sku"?: string | null,"stock"?: number
                  }
                  Update: {
                    "id"?: string,"position"?: number,"product_id"?: string,"size"?: string,"sku"?: string | null,"stock"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "product_variants_product_id_fkey"
      columns: ["product_id"]
isOneToOne: false
      referencedRelation: "products"
      referencedColumns: ["id"]
    }
                  ]
                },"products": {
                  Row: {
                    "care": string | null,"color": string | null,"compare_at_cents": number | null,"created_at": string,"description": string,"fit": string | null,"handle": string,"id": string,"label_new": boolean,"material": string | null,"meta_description": string | null,"meta_title": string | null,"position": number,"price_cents": number,"size_guide": string | null,"status": string,"title": string,"updated_at": string,"weight_grams": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "care"?: string | null,"color"?: string | null,"compare_at_cents"?: number | null,"created_at"?: string,"description"?: string,"fit"?: string | null,"handle": string,"id"?: string,"label_new"?: boolean,"material"?: string | null,"meta_description"?: string | null,"meta_title"?: string | null,"position"?: number,"price_cents"?: number,"size_guide"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"weight_grams"?: number | null
                  }
                  Update: {
                    "care"?: string | null,"color"?: string | null,"compare_at_cents"?: number | null,"created_at"?: string,"description"?: string,"fit"?: string | null,"handle"?: string,"id"?: string,"label_new"?: boolean,"material"?: string | null,"meta_description"?: string | null,"meta_title"?: string | null,"position"?: number,"price_cents"?: number,"size_guide"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"weight_grams"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "address_line": string | null,"avatar_url": string | null,"city": string | null,"country": string | null,"created_at": string,"first_name": string | null,"last_name": string | null,"nickname": string,"phone": string | null,"postal_code": string | null,"province": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_line"?: string | null,"avatar_url"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"first_name"?: string | null,"last_name"?: string | null,"nickname": string,"phone"?: string | null,"postal_code"?: string | null,"province"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "address_line"?: string | null,"avatar_url"?: string | null,"city"?: string | null,"country"?: string | null,"created_at"?: string,"first_name"?: string | null,"last_name"?: string | null,"nickname"?: string,"phone"?: string | null,"postal_code"?: string | null,"province"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"settings": {
                  Row: {
                    "camicazze_discount_percent": number,"free_shipping_threshold_cents": number | null,"id": number,"low_stock_threshold": number,"shipping_flat_cents": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "camicazze_discount_percent"?: number,"free_shipping_threshold_cents"?: number | null,"id"?: number,"low_stock_threshold"?: number,"shipping_flat_cents"?: number,"updated_at"?: string
                  }
                  Update: {
                    "camicazze_discount_percent"?: number,"free_shipping_threshold_cents"?: number | null,"id"?: number,"low_stock_threshold"?: number,"shipping_flat_cents"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"site_visits": {
                  Row: {
                    "created_at": string,"id": string,"path": string,"user_id": string | null,"visitor_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"path": string,"user_id"?: string | null,"visitor_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"path"?: string,"user_id"?: string | null,"visitor_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_customers": {
                  Row: {
                    "created_at": string,"customer_id": string,"livemode": boolean,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"customer_id": string,"livemode": boolean,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"customer_id"?: string,"livemode"?: boolean,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_events": {
                  Row: {
                    "event_id": string,"processed_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"processed_at"?: string,"type": string
                  }
                  Update: {
                    "event_id"?: string,"processed_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"id": string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role": Database["public"]['Enums']["app_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: Database["public"]['Enums']["app_role"],"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "public_profiles": {
                  Row: {
                    "avatar_url": string | null,"nickname": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "avatar_url"?: string | null,"nickname"?: string | null,"user_id"?: string | null
                         }
                        Update: {
                           "avatar_url"?: string | null,"nickname"?: string | null,"user_id"?: string | null
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "_order_net_cents":
{ Args: { "o": Omit<Database["public"]['Tables']["orders"]['Row'], Database["public"]['Tables']["orders"]['ComputedFields']> }; Returns: number
                           },
"_unreferenced_paths":
{ Args: { "paths": (string)[] }; Returns: (string)[]
                           },
"admin_dashboard":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"admin_delete_products":
{ Args: { "ids": (string)[] }; Returns: (string)[]
                           },
"admin_duplicate_product":
{ Args: { "src": string }; Returns: string
                           },
"admin_orphan_image_paths":
{ Args: Record<PropertyKey, never>; Returns: {
              "created_at": string,"path": string,"size_bytes": number
            }[]
                           },
"admin_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "address_line": string,"best_score": number,"cart": Json,"city": string,"discount_used_at": string,"discount_won_at": string,"email": string,"first_name": string,"last_name": string,"last_order_at": string,"last_sign_in_at": string,"last_visit_at": string,"login_count": number,"nickname": string,"orders_count": number,"phone": string,"postal_code": string,"signup_at": string,"total_spent_cents": number,"user_id": string,"visit_count": number,"votes_count": number
            }[]
                           },
"admin_reorder_products":
{ Args: { "ids": (string)[] }; Returns: undefined
                           },
"admin_save_product":
{ Args: { "payload": Json }; Returns: Json
                           },
"admin_set_fulfillment":
{ Args: { "p_carrier"?: string,"p_order_id": string,"p_shipped": boolean,"p_tracking"?: string }; Returns: undefined
                           },
"admin_set_products_status":
{ Args: { "ids": (string)[],"new_status": string }; Returns: Json
                           },
"admin_set_stock":
{ Args: { "p_note"?: string,"p_stock": number,"p_variant_id": string }; Returns: number
                           },
"apply_refund":
{ Args: { "p_order_id": string,"p_refunded_cents": number }; Returns: string
                           },
"claim_camicazze_discount":
{ Args: Record<PropertyKey, never>; Returns: {
              "order_id": string | null,
"percent": number,
"used_at": string | null,
"user_id": string,
"won_at": string
            }
                          SetofOptions: {
        from: "*"
        to: "discounts"
        isOneToOne: true
        isSetofReturn: false
      } },
"delete_my_account":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"fulfill_order":
{ Args: { "p_amount_paid_cents"?: number,"p_email"?: string,"p_livemode"?: boolean,"p_order_id": string,"p_payment_intent"?: string }; Returns: string
                           },
"has_role":
{ Args: { "_role": Database["public"]['Enums']["app_role"],"_user_id": string }; Returns: boolean
                           },
"is_admin_unlocked":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"restock_order":
{ Args: { "p_admin"?: string,"p_order_id": string }; Returns: number
                           }
          }
          Enums: {
            "app_role": "admin"|"user"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            "app_role": ["admin", "user"]
          }
        }
} as const
