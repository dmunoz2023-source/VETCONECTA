/** Event types of `clinical.clinical_events.type` and of CreateClinicalEventDto (F2). */
export type ClinicalEventType = "consultation" | "vaccine" | "checkup";

/** Vaccine data of an event (`clinical.vaccination_details`); only vaccine events have it. */
export interface VaccinationDetails {
  vaccine: string | null;
  batch: string | null;
  laboratory: string | null;
  /** "YYYY-MM-DD": date of the next dose. */
  boosterDate: string | null;
}

/** Clinical event as returned by clinical-records-service (`clinical.clinical_events` entity). */
export interface ClinicalEvent {
  id: string;
  petId: string;
  /** Veterinarian who registered it; the backend takes it from the JWT (BR-3). */
  veterinarianId: string;
  type: ClinicalEventType;
  /** ISO date and time (timestamptz column). */
  date: string;
  /** PostgreSQL returns decimal columns as text, e.g. "8.50". */
  weightKg: string | number | null;
  temperatureC: string | number | null;
  reason: string | null;
  diagnosis: string | null;
  notes: string | null;
  /** "YYYY-MM-DD": next checkup (consultation and checkup events). */
  nextCheckup: string | null;
  vaccinationDetails?: VaccinationDetails | null;
}

/** Fields filled in by the registration form (UC-06). */
export interface ClinicalEventFormValues {
  /** Empty until the veterinarian picks a type. */
  type: ClinicalEventType | "";
  date: string;
  weightKg: string;
  notes: string;
  /** Consultation and checkup only. */
  diagnosis: string;
  /** Next checkup (consultation and checkup) or next dose (vaccine). */
  nextCheckup: string;
  /** Vaccine only. */
  vaccineName: string;
  /** Vaccine only. */
  batch: string;
}

/** Veterinarian summary returned inside F3 history events. */
export interface VetSummary {
  id: string;
  name: string | null;
}

/** Vaccine detail inside F3 history events. */
export interface HistoryVaccination {
  vaccine: string | null;
  laboratory: string | null;
  batch: string | null;
  boosterDate: string | null;
}

/** Clinical event item returned by `GET /v1/clinical/pets/:petId/history` (F3). */
export interface ClinicalHistoryEvent {
  id: string;
  type: ClinicalEventType;
  date: string;
  weightKg: number | null;
  temperatureC: number | null;
  reason: string | null;
  diagnosis?: string | null;
  notes: string | null;
  nextCheckup: string | null;
  vaccination: HistoryVaccination | null;
  vet: VetSummary;
}

export type ClinicalHistoryAppointmentStatus =
  | "booked"
  | "confirmed"
  | "completed"
  | "cancelled"
  | "no_show";

/** Past appointment item returned by `GET /v1/clinical/pets/:petId/history` (F3). */
export interface ClinicalHistoryAppointment {
  id: string;
  startTime: string;
  endTime: string;
  status: ClinicalHistoryAppointmentStatus | string;
  vetUserId: string;
  specialtyId: string;
}

/** Pagination metadata returned by `GET /v1/clinical/pets/:petId/history` (F3). */
export interface ClinicalHistoryMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

/** Full consolidated response of `GET /v1/clinical/pets/:petId/history` (F3). */
export interface ClinicalHistoryResponse {
  data: ClinicalHistoryEvent[];
  meta: ClinicalHistoryMeta;
  appointments: ClinicalHistoryAppointment[];
  appointmentsAvailable: boolean;
}

/** Query filters supported by `GET /v1/clinical/pets/:petId/history` (F3). */
export interface ClinicalHistoryQuery {
  type?: ClinicalEventType | "";
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

/** Treatment regimen item returned by `GET /v1/clinical/pets/:petId/treatments` (K1). */
export interface ClinicalTreatment {
  id: string;
  clinicalEventId: string | null;
  petId: string;
  medication: string | null;
  dose: string | null;
  route: string | null;
  frequencyHours: number | null;
  durationDays: number | null;
  startDate: string | null;
  instructions: string | null;
  active: boolean;
}
