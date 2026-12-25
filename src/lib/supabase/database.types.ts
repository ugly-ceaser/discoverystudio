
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
            "admin_actions": {
                  Row: {
                    "action": string,"admin_email": string,"admin_id": string,"created_at": string,"detail": NonNullable<Json>,"id": string,"project_id": string | null,"reason": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"admin_email": string,"admin_id": string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"project_id"?: string | null,"reason"?: string | null
                  }
                  Update: {
                    "action"?: string,"admin_email"?: string,"admin_id"?: string,"created_at"?: string,"detail"?: NonNullable<Json>,"id"?: string,"project_id"?: string | null,"reason"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"ai_calls": {
                  Row: {
                    "attempt": number,"cached_tokens": number | null,"cost_usd": number | null,"created_at": string,"error": string | null,"id": string,"input_tokens": number | null,"latency_ms": number | null,"model": string,"outcome": string,"output_tokens": number | null,"parent_id": string | null,"price_id": number | null,"project_id": string,"prompt_version": number,"provider": string,"purpose": string,"reasoning": string | null,"refused": (string)[] | null,"reserved_tokens": number,"response_id": string | null,"trace_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "attempt"?: number,"cached_tokens"?: number | null,"cost_usd"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"latency_ms"?: number | null,"model": string,"outcome"?: string,"output_tokens"?: number | null,"parent_id"?: string | null,"price_id"?: number | null,"project_id": string,"prompt_version": number,"provider"?: string,"purpose": string,"reasoning"?: string | null,"refused"?: (string)[] | null,"reserved_tokens": number,"response_id"?: string | null,"trace_id"?: string | null
                  }
                  Update: {
                    "attempt"?: number,"cached_tokens"?: number | null,"cost_usd"?: number | null,"created_at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number | null,"latency_ms"?: number | null,"model"?: string,"outcome"?: string,"output_tokens"?: number | null,"parent_id"?: string | null,"price_id"?: number | null,"project_id"?: string,"prompt_version"?: number,"provider"?: string,"purpose"?: string,"reasoning"?: string | null,"refused"?: (string)[] | null,"reserved_tokens"?: number,"response_id"?: string | null,"trace_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_calls_price_id_fkey"
      columns: ["price_id"]
isOneToOne: false
      referencedRelation: "ai_prices"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_calls_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_calls_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_calls_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_checks": {
                  Row: {
                    "created_at": string,"found": number,"ids": (string)[],"passed": boolean,"rule": string,"trace_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"found": number,"ids"?: (string)[],"passed": boolean,"rule": string,"trace_id": string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"found"?: number,"ids"?: (string)[],"passed"?: boolean,"rule"?: string,"trace_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_checks_trace_id_fkey"
      columns: ["trace_id"]
isOneToOne: false
      referencedRelation: "admin_ai_traces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_checks_trace_id_fkey"
      columns: ["trace_id"]
isOneToOne: false
      referencedRelation: "ai_traces"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_prices": {
                  Row: {
                    "cached": number,"created_at": string,"id": number,"input": number,"model": string,"output": number,"provider": string,"valid_from": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cached": number,"created_at"?: string,"id"?: never,"input": number,"model": string,"output": number,"provider"?: string,"valid_from": string
                  }
                  Update: {
                    "cached"?: number,"created_at"?: string,"id"?: never,"input"?: number,"model"?: string,"output"?: number,"provider"?: string,"valid_from"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_reviews": {
                  Row: {
                    "admin_email": string,"admin_id": string,"case_id": string,"correction": string | null,"created_at": string,"explanation": string | null,"id": string,"run_at": string,"severity": string | null,"status": string,"verdict": string
                  }
                  ComputedFields: never
                  Insert: {
                    "admin_email": string,"admin_id": string,"case_id": string,"correction"?: string | null,"created_at"?: string,"explanation"?: string | null,"id"?: string,"run_at": string,"severity"?: string | null,"status": string,"verdict": string
                  }
                  Update: {
                    "admin_email"?: string,"admin_id"?: string,"case_id"?: string,"correction"?: string | null,"created_at"?: string,"explanation"?: string | null,"id"?: string,"run_at"?: string,"severity"?: string | null,"status"?: string,"verdict"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_steps": {
                  Row: {
                    "detail": NonNullable<Json>,"duration_ms": number,"id": string,"operation": string,"parent_id": string | null,"started_at": string,"status": string,"trace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "detail"?: NonNullable<Json>,"duration_ms": number,"id": string,"operation": string,"parent_id"?: string | null,"started_at": string,"status": string,"trace_id": string
                  }
                  Update: {
                    "detail"?: NonNullable<Json>,"duration_ms"?: number,"id"?: string,"operation"?: string,"parent_id"?: string | null,"started_at"?: string,"status"?: string,"trace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_steps_trace_id_fkey"
      columns: ["trace_id"]
isOneToOne: false
      referencedRelation: "admin_ai_traces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_steps_trace_id_fkey"
      columns: ["trace_id"]
isOneToOne: false
      referencedRelation: "ai_traces"
      referencedColumns: ["id"]
    }
                  ]
                },"ai_traces": {
                  Row: {
                    "duration_ms": number,"error": string | null,"id": string,"kind": string,"project_id": string,"response_id": string | null,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "duration_ms": number,"error"?: string | null,"id": string,"kind": string,"project_id": string,"response_id"?: string | null,"started_at": string,"status": string
                  }
                  Update: {
                    "duration_ms"?: number,"error"?: string | null,"id"?: string,"kind"?: string,"project_id"?: string,"response_id"?: string | null,"started_at"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_traces_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_traces_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_traces_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"category_skips": {
                  Row: {
                    "category": string,"created_at": string,"id": string,"kind": string,"project_id": string,"quote": string,"reason": string,"response_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"id"?: string,"kind": string,"project_id": string,"quote": string,"reason": string,"response_id": string,"status"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"project_id"?: string,"quote"?: string,"reason"?: string,"response_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "category_skips_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "category_skips_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"deletion_notices": {
                  Row: {
                    "project_id": string,"sent_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "project_id": string,"sent_at"?: string
                  }
                  Update: {
                    "project_id"?: string,"sent_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deletion_notices_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deletion_notices_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"discovery_approvals": {
                  Row: {
                    "approved_at": string,"approved_by": string,"findings": (string)[],"id": string,"left_out": (string)[],"open_points": NonNullable<Json>,"project_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string,"approved_by": string,"findings": (string)[],"id"?: string,"left_out": (string)[],"open_points": NonNullable<Json>,"project_id": string,"version": number
                  }
                  Update: {
                    "approved_at"?: string,"approved_by"?: string,"findings"?: (string)[],"id"?: string,"left_out"?: (string)[],"open_points"?: NonNullable<Json>,"project_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_approvals_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    }
                  ]
                },"discovery_sessions": {
                  Row: {
                    "bank_version": number,"checked_at": string | null,"created_at": string,"id": string,"limits": Json | null,"max_questions": number,"paced": boolean,"project_id": string,"question_count": number,"skipped_topics": (string)[],"state": string,"turn_started_at": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_version": number,"checked_at"?: string | null,"created_at"?: string,"id"?: string,"limits"?: Json | null,"max_questions"?: number,"paced"?: boolean,"project_id": string,"question_count"?: number,"skipped_topics"?: (string)[],"state"?: string,"turn_started_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "bank_version"?: number,"checked_at"?: string | null,"created_at"?: string,"id"?: string,"limits"?: Json | null,"max_questions"?: number,"paced"?: boolean,"project_id"?: string,"question_count"?: number,"skipped_topics"?: (string)[],"state"?: string,"turn_started_at"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "discovery_sessions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discovery_sessions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"discovery_starts": {
                  Row: {
                    "confirmed_at": string | null,"consent_version": string | null,"created_at": string,"email": string,"id": string,"idea": string,"ip_hash": string,"sent_at": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "confirmed_at"?: string | null,"consent_version"?: string | null,"created_at"?: string,"email": string,"id"?: string,"idea": string,"ip_hash": string,"sent_at"?: string | null,"user_id"?: string | null
                  }
                  Update: {
                    "confirmed_at"?: string | null,"consent_version"?: string | null,"created_at"?: string,"email"?: string,"id"?: string,"idea"?: string,"ip_hash"?: string,"sent_at"?: string | null,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"documents": {
                  Row: {
                    "approval_id": string,"approved_at": string,"approved_by": string,"content": NonNullable<Json>,"id": string,"project_id": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_id": string,"approved_at"?: string,"approved_by": string,"content": NonNullable<Json>,"id"?: string,"project_id": string,"version": number
                  }
                  Update: {
                    "approval_id"?: string,"approved_at"?: string,"approved_by"?: string,"content"?: NonNullable<Json>,"id"?: string,"project_id"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_approval_id_fkey"
      columns: ["approval_id"]
isOneToOne: false
      referencedRelation: "discovery_approvals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    }
                  ]
                },"dollar_rates": {
                  Row: {
                    "fetched_at": string,"naira": number,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fetched_at": string,"naira": number,"source": string
                  }
                  Update: {
                    "fetched_at"?: string,"naira"?: number,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                },"enquiries": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"ip_hash": string,"message": string,"name": string,"sent_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"ip_hash": string,"message": string,"name": string,"sent_at"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"ip_hash"?: string,"message"?: string,"name"?: string,"sent_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"finding_evidence": {
                  Row: {
                    "finding_id": string,"id": string,"kind": string,"project_id": string,"quote": string,"response_id": string,"starts_at": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "finding_id": string,"id"?: string,"kind": string,"project_id": string,"quote": string,"response_id": string,"starts_at"?: number | null
                  }
                  Update: {
                    "finding_id"?: string,"id"?: string,"kind"?: string,"project_id"?: string,"quote"?: string,"response_id"?: string,"starts_at"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "finding_evidence_finding_id_project_id_fkey"
      columns: ["finding_id","project_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id","project_id"]
    },{
      foreignKeyName: "finding_evidence_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"findings": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"approved_version": number | null,"classification": string,"created_at": string,"id": string,"item": string,"outdated": boolean,"project_id": string,"removed_by": string | null,"replaces_id": string | null,"source": string,"statement": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_version"?: number | null,"classification": string,"created_at"?: string,"id"?: string,"item": string,"outdated"?: boolean,"project_id": string,"removed_by"?: string | null,"replaces_id"?: string | null,"source"?: string,"statement": string,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_version"?: number | null,"classification"?: string,"created_at"?: string,"id"?: string,"item"?: string,"outdated"?: boolean,"project_id"?: string,"removed_by"?: string | null,"replaces_id"?: string | null,"source"?: string,"statement"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "findings_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "findings_replaces_id_fkey"
      columns: ["replaces_id"]
isOneToOne: false
      referencedRelation: "findings"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"checkout_url": string | null,"created_at": string,"currency": string,"document_id": string | null,"email_tried_at": string | null,"emailed_at": string | null,"id": string,"live": boolean,"paid_at": string | null,"project_id": string | null,"provider_id": string | null,"rate": number,"reference": string,"status": string,"usd_cents": number,"user_id": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"checkout_url"?: string | null,"created_at"?: string,"currency"?: string,"document_id"?: string | null,"email_tried_at"?: string | null,"emailed_at"?: string | null,"id"?: string,"live": boolean,"paid_at"?: string | null,"project_id"?: string | null,"provider_id"?: string | null,"rate": number,"reference": string,"status"?: string,"usd_cents": number,"user_id"?: string | null,"version": number
                  }
                  Update: {
                    "amount"?: number,"checkout_url"?: string | null,"created_at"?: string,"currency"?: string,"document_id"?: string | null,"email_tried_at"?: string | null,"emailed_at"?: string | null,"id"?: string,"live"?: boolean,"paid_at"?: string | null,"project_id"?: string | null,"provider_id"?: string | null,"rate"?: number,"reference"?: string,"status"?: string,"usd_cents"?: number,"user_id"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"prices": {
                  Row: {
                    "created_at": string,"id": number,"usd_cents": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"usd_cents": number
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"usd_cents"?: number
                  }
                  Relationships: [
                    
                  ]
                },"project_summaries": {
                  Row: {
                    "basis": string,"content": NonNullable<Json>,"project_id": string,"written_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "basis": string,"content": NonNullable<Json>,"project_id": string,"written_at"?: string
                  }
                  Update: {
                    "basis"?: string,"content"?: NonNullable<Json>,"project_id"?: string,"written_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_summaries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_summaries_project_id_fkey"
      columns: ["project_id"]
isOneToOne: true
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "client_role": string | null,"company": string | null,"created_at": string,"id": string,"name": string | null,"owner_id": string,"shared_until": string | null,"start_id": string,"steps_done": number,"type": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_role"?: string | null,"company"?: string | null,"created_at"?: string,"id"?: string,"name"?: string | null,"owner_id": string,"shared_until"?: string | null,"start_id": string,"steps_done"?: number,"type"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "client_role"?: string | null,"company"?: string | null,"created_at"?: string,"id"?: string,"name"?: string | null,"owner_id"?: string,"shared_until"?: string | null,"start_id"?: string,"steps_done"?: number,"type"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_start_id_fkey"
      columns: ["start_id"]
isOneToOne: true
      referencedRelation: "discovery_starts"
      referencedColumns: ["id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "bank_key": string | null,"basis": Json | null,"created_at": string,"hint": string | null,"id": string,"is_clarification": boolean,"item": string | null,"multiple": boolean,"option_details": (string)[] | null,"options": (string)[] | null,"project_id": string,"sequence": number,"source": string,"status": string,"text": string,"topic": string,"why": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_key"?: string | null,"basis"?: Json | null,"created_at"?: string,"hint"?: string | null,"id"?: string,"is_clarification"?: boolean,"item"?: string | null,"multiple"?: boolean,"option_details"?: (string)[] | null,"options"?: (string)[] | null,"project_id": string,"sequence": number,"source"?: string,"status"?: string,"text": string,"topic": string,"why"?: string | null
                  }
                  Update: {
                    "bank_key"?: string | null,"basis"?: Json | null,"created_at"?: string,"hint"?: string | null,"id"?: string,"is_clarification"?: boolean,"item"?: string | null,"multiple"?: boolean,"option_details"?: (string)[] | null,"options"?: (string)[] | null,"project_id"?: string,"sequence"?: number,"source"?: string,"status"?: string,"text"?: string,"topic"?: string,"why"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "questions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    }
                  ]
                },"responses": {
                  Row: {
                    "author_id": string,"chosen": (string)[] | null,"created_at": string,"id": string,"idempotency_key": string,"item": string | null,"kind": string,"original_text": string | null,"project_id": string,"question_id": string | null,"supersedes_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id": string,"chosen"?: (string)[] | null,"created_at"?: string,"id"?: string,"idempotency_key": string,"item"?: string | null,"kind"?: string,"original_text"?: string | null,"project_id": string,"question_id"?: string | null,"supersedes_id"?: string | null
                  }
                  Update: {
                    "author_id"?: string,"chosen"?: (string)[] | null,"created_at"?: string,"id"?: string,"idempotency_key"?: string,"item"?: string | null,"kind"?: string,"original_text"?: string | null,"project_id"?: string,"question_id"?: string | null,"supersedes_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "responses_project"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "responses_question_id_project_id_fkey"
      columns: ["question_id","project_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id","project_id"]
    },{
      foreignKeyName: "responses_supersedes_id_fkey"
      columns: ["supersedes_id"]
isOneToOne: true
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"session_items": {
                  Row: {
                    "item": string,"project_id": string,"response_id": string | null,"state": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "item": string,"project_id": string,"response_id"?: string | null,"state": string,"updated_at"?: string
                  }
                  Update: {
                    "item"?: string,"project_id"?: string,"response_id"?: string | null,"state"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "session_items_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    },{
      foreignKeyName: "session_items_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "responses"
      referencedColumns: ["id"]
    }
                  ]
                },"sign_in_requests": {
                  Row: {
                    "created_at": string,"email": string,"id": number,"ip_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: never,"ip_hash": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: never,"ip_hash"?: string
                  }
                  Relationships: [
                    
                  ]
                },"suggestion_runs": {
                  Row: {
                    "approval_id": string,"created_at": string,"part": string,"project_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approval_id": string,"created_at"?: string,"part": string,"project_id": string
                  }
                  Update: {
                    "approval_id"?: string,"created_at"?: string,"part"?: string,"project_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestion_runs_approval_id_fkey"
      columns: ["approval_id"]
isOneToOne: false
      referencedRelation: "discovery_approvals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "suggestion_runs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    }
                  ]
                },"suggestions": {
                  Row: {
                    "based_on": (string)[],"created_at": string,"decided_at": string | null,"decided_by": string | null,"id": string,"means": string,"outdated": boolean,"own_words": string | null,"position": number,"project_id": string,"section": string,"statement": string,"status": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "based_on": (string)[],"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"means": string,"outdated"?: boolean,"own_words"?: string | null,"position": number,"project_id": string,"section": string,"statement": string,"status"?: string,"title": string
                  }
                  Update: {
                    "based_on"?: (string)[],"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"id"?: string,"means"?: string,"outdated"?: boolean,"own_words"?: string | null,"position"?: number,"project_id"?: string,"section"?: string,"statement"?: string,"status"?: string,"title"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "suggestions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "discovery_sessions"
      referencedColumns: ["project_id"]
    }
                  ]
                }
          }
          Views: {
            "admin_ai_traces": {
                  Row: {
                    "broken": number | null,"calls": number | null,"cost": number | null,"duration_ms": number,"error": string | null,"id": string,"kind": string,"name": string | null,"project_id": string,"started_at": string,"status": string
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "ai_traces_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_traces_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_ai_usage": {
                  Row: {
                    "calls": number | null,"cost": number | null,"failed": number | null,"project_id": string,"purpose": string,"tokens": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "ai_calls_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_calls_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_clients": {
                  Row: {
                    "email": string,"first_at": string | null,"ideas": number | null,"last_at": string | null,"opened": boolean | null,"paid": number | null,"projects": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"admin_payments": {
                  Row: {
                    "amount": number,"created_at": string,"email": string | null,"emailed_at": string | null,"id": string,"live": boolean,"name": string | null,"paid_at": string | null,"project_id": string | null,"reference": string,"search": string | null,"status": string,"usd_cents": number,"version": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "payments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "admin_projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"admin_problems": {
                  Row: {
                    "at": string | null,"email": string | null,"kind": string | null,"name": string | null,"project_id": string | null,"times": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"admin_projects": {
                  Row: {
                    "ai_cost": number | null,"created_at": string,"email": string,"id": string,"max_questions": number | null,"name": string | null,"questions": number | null,"search": string | null,"shared_until": string | null,"stage": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "admin_ai_quality":
{ Args: { "p_from": string,"p_to": string }; Returns: Json
                           },
"admin_open_project":
{ Args: { "p_admin": string,"p_email": string,"p_project": string }; Returns: boolean
                           },
"admin_overview":
{ Args: { "p_live": boolean }; Returns: Json
                           },
"admin_reopen":
{ Args: { "p_admin": string,"p_email": string,"p_limits": Json,"p_project": string,"p_reason": string,"p_version": number }; Returns: string
                           },
"admin_resend":
{ Args: { "p_admin": string,"p_email": string,"p_reference": string }; Returns: string
                           },
"admin_set_price":
{ Args: { "p_admin": string,"p_email": string,"p_from": number,"p_reason": string,"p_to": number }; Returns: string
                           },
"adopt_answers":
{ Args: { "p_project": string,"p_responses": (string)[],"p_user": string }; Returns: string
                           },
"advance_discovery":
{ Args: { "p_action": string,"p_bank_version"?: number,"p_key"?: string,"p_next"?: Json,"p_project": string,"p_question"?: string,"p_text"?: string,"p_user": string,"p_version": number }; Returns: string
                           },
"allow_sign_in_email":
{ Args: { "p_email": string,"p_ip_hash": string }; Returns: boolean
                           },
"app_health":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"approve_discovery":
{ Args: { "p_open_points": Json,"p_project": string,"p_user": string,"p_version": number }; Returns: string
                           },
"approve_document":
{ Args: { "p_approval": string,"p_content": Json,"p_project": string,"p_user": string }; Returns: string
                           },
"approve_topic":
{ Args: { "p_category": string,"p_findings": (string)[],"p_project": string,"p_user": string }; Returns: string
                           },
"ask_interview_question":
{ Args: { "p_next": Json,"p_project": string }; Returns: undefined
                           },
"check_discovery":
{ Args: { "p_project": string }; Returns: {
              "ids": (string)[],"rule": string
            }[]
                           },
"claim_delivery":
{ Args: { "p_reference": string }; Returns: boolean
                           },
"claim_turn":
{ Args: { "p_project": string,"p_user": string }; Returns: string
                           },
"close_settled_points":
{ Args: { "p_project": string }; Returns: undefined
                           },
"correct_answer":
{ Args: { "p_key": string,"p_project": string,"p_question": string,"p_replaces": string,"p_text": string,"p_user": string }; Returns: string
                           },
"decide_suggestions":
{ Args: { "p_decision": string,"p_project": string,"p_suggestions": (string)[],"p_user": string,"p_words"?: string }; Returns: string
                           },
"delete_project":
{ Args: { "p_project": string,"p_user": string }; Returns: boolean
                           },
"delete_unused":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"empty_accounts":
{ Args: { "p_limit": number }; Returns: {
              "email": string,"id": string
            }[]
                           },
"fail_payment":
{ Args: { "p_reference": string }; Returns: undefined
                           },
"finish_check":
{ Args: { "p_items": Json,"p_learned": Json,"p_project": string,"p_user": string }; Returns: string
                           },
"finish_delivery":
{ Args: { "p_reference": string,"p_sent": boolean }; Returns: undefined
                           },
"finish_turn":
{ Args: { "p_items": Json,"p_next"?: Json,"p_project": string,"p_user": string,"p_version": number }; Returns: string
                           },
"hold_review":
{ Args: { "p_project": string,"p_user": string }; Returns: boolean
                           },
"learn_from_edit":
{ Args: { "p_items": Json,"p_learned": Json,"p_project": string,"p_response": string,"p_user": string }; Returns: string
                           },
"notices_due":
{ Args: { "p_limit": number }; Returns: {
              "email": string,"id": string,"name": string
            }[]
                           },
"open_start":
{ Args: { "p_email": string,"p_start": string,"p_user": string }; Returns: string
                           },
"record_ai_trace":
{ Args: { "p_steps": Json,"p_trace": Json }; Returns: boolean
                           },
"record_discovery_start":
{ Args: { "p_consent_version": string,"p_email": string,"p_idea": string,"p_ip_hash": string }; Returns: string
                           },
"record_enquiry":
{ Args: { "p_email": string,"p_ip_hash": string,"p_message": string,"p_name": string }; Returns: string
                           },
"record_response":
{ Args: { "p_chosen"?: (string)[],"p_key": string,"p_kind": string,"p_project": string,"p_question": string,"p_skip_category"?: boolean,"p_text"?: string,"p_user": string,"p_version": number }; Returns: string
                           },
"reopen_category":
{ Args: { "p_category": string,"p_project": string,"p_user": string }; Returns: string
                           },
"reserve_ai_call":
{ Args: { "p_about"?: Json,"p_budget": number,"p_model": string,"p_project": string,"p_prompt_version": number,"p_purpose": string,"p_tokens": number }; Returns: string
                           },
"retire_line":
{ Args: { "p_finding": string,"p_project": string,"p_user": string }; Returns: string
                           },
"revise_response":
{ Args: { "p_chosen"?: (string)[],"p_items": Json,"p_key": string,"p_kind": string,"p_project": string,"p_question": string,"p_replaces"?: string,"p_text"?: string,"p_user": string }; Returns: string
                           },
"save_checkout":
{ Args: { "p_reference": string,"p_url": string }; Returns: undefined
                           },
"save_interview_items":
{ Args: { "p_items": Json,"p_project": string }; Returns: undefined
                           },
"save_learned":
{ Args: { "p_items": Json,"p_learned": Json,"p_project": string,"p_response": string }; Returns: undefined
                           },
"save_suggestions":
{ Args: { "p_approval": string,"p_items": Json,"p_part": string,"p_project": string,"p_user": string }; Returns: string
                           },
"set_team_access":
{ Args: { "p_open": boolean,"p_project": string,"p_user": string }; Returns: boolean
                           },
"settle_item":
{ Args: { "p_item": string,"p_project": string }; Returns: undefined
                           },
"settle_payment":
{ Args: { "p_amount": number,"p_currency": string,"p_live": boolean,"p_paid_at": string,"p_provider_id": string,"p_reference": string }; Returns: string
                           },
"settle_turn":
{ Args: { "p_items": Json,"p_learned": Json,"p_next"?: Json,"p_project": string,"p_response": string,"p_user": string,"p_version": number }; Returns: string
                           },
"start_interview":
{ Args: { "p_limits": Json,"p_next": Json,"p_project": string,"p_user": string,"p_version": number }; Returns: string
                           },
"start_payment":
{ Args: { "p_amount": number,"p_live": boolean,"p_project": string,"p_rate": number,"p_reference": string,"p_usd_cents": number,"p_user": string,"p_version": number }; Returns: string
                           },
"steer_interview":
{ Args: { "p_action": string,"p_items"?: Json,"p_next"?: Json,"p_project": string,"p_user": string,"p_version": number }; Returns: string
                           },
"write_line":
{ Args: { "p_finding"?: string,"p_item": string,"p_key": string,"p_project": string,"p_text": string,"p_user": string }; Returns: string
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
            
          }
        }
} as const
