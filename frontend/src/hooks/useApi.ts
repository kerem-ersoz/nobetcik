"use client"

import useSWR, { mutate } from "swr"
import { apiFetch } from "@/lib/api"
import type {
  Doctor,
  DoctorPublic,
  DoctorCreate,
  DoctorUpdate,
  ShiftTemplate,
  ShiftTemplateCreate,
  ShiftTemplateUpdate,
  Schedule,
  Assignment,
  ScheduleGenerateRequest,
  ScheduleGenerateResponse,
  ScheduleReoptimizeRequest,
  Availability,
  AvailabilityBulkCreate,
  Holiday,
  HolidayCreate,
  Invitation,
  InvitationCreate,
  Organization,
} from "@/types/api"

const fetcher = <T,>(path: string) => apiFetch<T>(path)

// --- Doctors ---
export function useDoctors() {
  return useSWR<(Doctor | DoctorPublic)[]>("/api/v1/doctors", fetcher)
}

export function useMyProfile() {
  return useSWR<Doctor>("/api/v1/doctors/me", fetcher)
}

export async function createDoctor(data: DoctorCreate) {
  const result = await apiFetch<Doctor>("/api/v1/doctors", {
    method: "POST",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/doctors")
  return result
}

export async function updateDoctor(id: string, data: DoctorUpdate) {
  const result = await apiFetch<Doctor>(`/api/v1/doctors/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/doctors")
  return result
}

// --- Shift Templates ---
export function useShiftTemplates() {
  return useSWR<ShiftTemplate[]>("/api/v1/shift-templates", fetcher)
}

export async function createShiftTemplate(data: ShiftTemplateCreate) {
  const result = await apiFetch<ShiftTemplate>("/api/v1/shift-templates", {
    method: "POST",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/shift-templates")
  return result
}

export async function updateShiftTemplate(id: string, data: ShiftTemplateUpdate) {
  const result = await apiFetch<ShiftTemplate>(`/api/v1/shift-templates/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/shift-templates")
  return result
}

export async function deleteShiftTemplate(id: string) {
  await apiFetch(`/api/v1/shift-templates/${encodeURIComponent(id)}`, { method: "DELETE" })
  await mutate("/api/v1/shift-templates")
}

// --- Schedules ---
export function useSchedules() {
  return useSWR<Schedule[]>("/api/v1/schedules", fetcher)
}

export function useSchedule(id: string | null) {
  return useSWR<Schedule>(id ? `/api/v1/schedules/${id}` : null, fetcher)
}

export function useAssignments(scheduleId: string | null) {
  return useSWR<Assignment[]>(
    scheduleId ? `/api/v1/schedules/${scheduleId}/assignments` : null,
    fetcher
  )
}

export async function generateSchedule(data: ScheduleGenerateRequest) {
  const result = await apiFetch<ScheduleGenerateResponse>("/api/v1/schedules/generate", {
    method: "POST",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/schedules")
  return result
}

export async function reoptimizeSchedule(scheduleId: string, data: ScheduleReoptimizeRequest) {
  const result = await apiFetch<Schedule>(
    `/api/v1/schedules/${encodeURIComponent(scheduleId)}/re-optimize`,
    { method: "POST", body: JSON.stringify(data) }
  )
  await mutate("/api/v1/schedules")
  await mutate(`/api/v1/schedules/${scheduleId}/assignments`)
  return result
}

export async function publishSchedule(scheduleId: string) {
  const result = await apiFetch<Schedule>(
    `/api/v1/schedules/${encodeURIComponent(scheduleId)}/publish`,
    { method: "PATCH" }
  )
  await mutate("/api/v1/schedules")
  return result
}

export async function deleteSchedule(scheduleId: string) {
  await apiFetch(`/api/v1/schedules/${encodeURIComponent(scheduleId)}`, { method: "DELETE" })
  await mutate("/api/v1/schedules")
}

// --- Assignment CRUD ---
export async function createAssignment(scheduleId: string, data: { doctor_id: string; shift_template_id: string; date: string }) {
  const result = await apiFetch<Assignment>(`/api/v1/schedules/${encodeURIComponent(scheduleId)}/assignments`, {
    method: "POST",
    body: JSON.stringify({ schedule_id: scheduleId, ...data }),
  })
  await mutate(`/api/v1/schedules/${scheduleId}/assignments`)
  return result
}

export async function updateAssignment(assignmentId: string, data: { doctor_id?: string; shift_template_id?: string }) {
  const result = await apiFetch<Assignment>(`/api/v1/schedules/assignments/${encodeURIComponent(assignmentId)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  })
  return result
}

export async function deleteAssignment(assignmentId: string, scheduleId: string) {
  await apiFetch(`/api/v1/schedules/assignments/${encodeURIComponent(assignmentId)}`, { method: "DELETE" })
  await mutate(`/api/v1/schedules/${scheduleId}/assignments`)
}

// --- Availability ---
export function useAvailability(doctorId: string | null) {
  return useSWR<Availability[]>(
    doctorId ? `/api/v1/availability/${doctorId}` : null,
    fetcher
  )
}

export async function submitAvailability(data: AvailabilityBulkCreate) {
  const result = await apiFetch<Availability[]>("/api/v1/availability", {
    method: "POST",
    body: JSON.stringify(data),
  })
  // Revalidate all availability keys
  await mutate((key: string) => typeof key === "string" && key.startsWith("/api/v1/availability"))
  return result
}

export async function deleteAvailability(id: string) {
  await apiFetch(`/api/v1/availability/${encodeURIComponent(id)}`, { method: "DELETE" })
  await mutate((key: string) => typeof key === "string" && key.startsWith("/api/v1/availability"))
}

// --- Holidays ---
export function useHolidays() {
  return useSWR<Holiday[]>("/api/v1/holidays", fetcher)
}

export async function createHoliday(data: HolidayCreate) {
  const result = await apiFetch<Holiday>("/api/v1/holidays", {
    method: "POST",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/holidays")
  return result
}

export async function deleteHoliday(id: string) {
  await apiFetch(`/api/v1/holidays/${encodeURIComponent(id)}`, { method: "DELETE" })
  await mutate("/api/v1/holidays")
}

// --- Invitations ---
export function useInvitations() {
  return useSWR<Invitation[]>("/api/v1/invitations", fetcher)
}

export async function createInvitation(data: InvitationCreate) {
  const result = await apiFetch<Invitation>("/api/v1/invitations", {
    method: "POST",
    body: JSON.stringify(data),
  })
  await mutate("/api/v1/invitations")
  return result
}

// --- Organizations ---
export function useOrganizations() {
  return useSWR<Organization[]>("/api/v1/organizations", fetcher)
}
