// Types matching backend Pydantic schemas

// --- Doctor ---
export interface Doctor {
  id: string
  org_id: string
  name: string
  email: string | null
  phone: string | null
  seniority: number
  tags: string[]
  meta: Record<string, unknown>
  created_at: string
}

export interface DoctorPublic {
  id: string
  name: string
  seniority: number
  tags: string[]
}

export interface DoctorCreate {
  name: string
  email?: string
  phone?: string
  seniority?: number
  tags?: string[]
}

export interface DoctorUpdate {
  name?: string
  phone?: string
  seniority?: number
  tags?: string[]
  meta?: Record<string, unknown>
}

// --- Organization ---
export interface Organization {
  id: string
  name: string
  slug: string
  settings: Record<string, unknown>
  meta: Record<string, unknown>
  created_at: string
}

export interface OrgCreate {
  name: string
  slug: string
}

export interface OrgUpdate {
  name?: string
  settings?: Record<string, unknown>
}

// --- Shift Template ---
export interface ShiftTemplate {
  id: string
  org_id: string
  name: string
  description: string | null
  is_night: boolean
  required_count: number
  required_tags: string[]
  min_seniority: number
  config: Record<string, unknown>
  created_at: string
}

export interface ShiftTemplateCreate {
  name: string
  description?: string
  is_night?: boolean
  required_count?: number
  required_tags?: string[]
  min_seniority?: number
  config?: Record<string, unknown>
}

export interface ShiftTemplateUpdate {
  name?: string
  description?: string
  is_night?: boolean
  required_count?: number
  required_tags?: string[]
  min_seniority?: number
  config?: Record<string, unknown>
}

// --- Schedule ---
export type ScheduleStatus = "draft" | "published"

export interface Schedule {
  id: string
  org_id: string
  month_start: string
  status: ScheduleStatus
  created_at: string
}

export interface Assignment {
  id: string
  schedule_id: string
  doctor_id: string
  shift_template_id: string
  date: string
  is_manual_override: boolean
  doctor_display_name?: string
}

export interface ScheduleGenerateRequest {
  month_start: string
}

export interface ScheduleGenerateResponse {
  schedule: Schedule
  progress_url: string
}

export interface ScheduleReoptimizeRequest {
  locked_assignments: string[]
}

// --- Availability ---
export type AvailabilityStatus = "blocked" | "preferred"

export interface Availability {
  id: string
  doctor_id: string
  date: string
  status: AvailabilityStatus
  reason: string | null
  created_at: string
}

export interface AvailabilityCreate {
  date: string
  status?: AvailabilityStatus
  reason?: string
}

export interface AvailabilityBulkCreate {
  entries: AvailabilityCreate[]
}

// --- Holiday ---
export interface Holiday {
  id: string
  org_id: string
  date: string
  name: string
  description: string | null
  created_at: string
}

export interface HolidayCreate {
  date: string
  name: string
  description?: string
}

// --- Invitation ---
export type InvitationStatus = "pending" | "accepted" | "expired"
export type UserRole = "admin" | "scheduler" | "doctor"

export interface Invitation {
  id: string
  org_id: string
  email: string
  role: UserRole
  status: InvitationStatus
  invited_by: string
  created_at: string
}

export interface InvitationCreate {
  email: string
  role: UserRole
}

// --- Consent ---
export interface Consent {
  id: string
  doctor_id: string
  consent_type: string
  consent_version: string
  granted: boolean
  created_at: string
}

export interface ConsentCreate {
  consent_type?: string
}

// --- SSE Progress Event ---
export interface SolverProgressEvent {
  stage: "queued" | "solving" | "complete" | "failed"
  progress?: number
  message?: string
  schedule_id?: string
}
