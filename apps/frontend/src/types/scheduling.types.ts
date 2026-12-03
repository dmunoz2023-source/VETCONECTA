export type AppointmentStatus =
  | "reservada"
  | "confirmada"
  | "realizada"
  | "cancelada"
  | "no_asistio";

export type SlotStatus = "libre" | "reservado" | "bloqueado";

export interface CalendarEvent {
  id: string;
  slotId?: string;
  petId?: string;
  clientId?: string;
  title: string;
  patientName: string;
  clientName: string;
  phone: string;
  vetId: string;
  vetName: string;
  specialtyId: string;
  specialtyName: string;
  start: Date;
  end: Date;
  status: AppointmentStatus | "bloqueado";
  isAllDay?: boolean;
  color?: string;
  blockReason?: string;
  blockNotes?: string | null;
}

export interface AvailabilityBlock {
  startTime: string;
  endTime: string;
}

export interface VetOption {
  id: string;
  name: string;
  specialties: string[];
}

export interface SpecialtyOption {
  id: string;
  name: string;
}

/** Cuerpo real de POST /v1/scheduling/appointments (CreateCitaDto). */
export interface NewBookingPayload {
  petId: string;
  vetUserId: string;
  specialtyId: string;
  /** ISO 8601 con zona horaria, ej. "2026-12-03T09:00:00-03:00". */
  startTime: string;
}
