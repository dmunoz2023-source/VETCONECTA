import React, { useState } from "react";
import type { NewBookingPayload } from "../../../../types/scheduling.types";
import type { Specialty, Vet } from "../../../../types/agenda.types";
import { formatVetName } from "../../../../utils/agenda";
import Button from "../../../../components/common/Button";
import Modal from "../../../../components/feedback/Modal";
import styles from "./NewPhoneBooking.module.css";

interface NewPhoneBookingProps {
  onClose: () => void;
  onSave: (payload: NewBookingPayload) => Promise<void>;
  /** [FIX-N4] Veterinarios y especialidades del catálogo (DEF-M1-002, punto 2). */
  vets: Vet[];
  specialties: Specialty[];
}

export const NewPhoneBooking: React.FC<NewPhoneBookingProps> = ({ onClose, onSave, vets, specialties }) => {
  const [patientName, setPatientName] = useState("");
  const [clientName, setClientName] = useState("");
  const [phone, setPhone] = useState("");
  const [vetId, setVetId] = useState("");
  const [specialtyId, setSpecialtyId] = useState("");
  const [date, setDate] = useState("");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("09:30");

  const [submitting, setSubmitting] = useState(false);
  const [conflictError, setConflictError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictError(null);
    setSubmitting(true);

    try {
      await onSave({
        patientName,
        clientName,
        phone,
        vetId,
        specialtyId,
        date,
        startTime,
        endTime,
      });
      onClose();
    } catch (err: unknown) {
      const errorObj = err as { isSlotTaken?: boolean; message?: string };
      if (errorObj.isSlotTaken || errorObj.message?.includes("reservado")) {
        setConflictError("Ese horario ya está reservado. Elige otra hora u otro veterinario.");
      } else {
        setConflictError(errorObj.message || "No se pudo registrar la cita.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal title="Reserva telefónica" onClose={onClose}>
        <form onSubmit={handleSubmit} className={styles.form}>
          {conflictError && (
            <div className={styles.conflictBanner} role="alert">
              {conflictError}
            </div>
          )}

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Mascota</span>
              <input
                type="text"
                required
                placeholder="Ej. Perlita"
                value={patientName}
                onChange={(e) => setPatientName(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>Tutor</span>
              <input
                type="text"
                required
                placeholder="Ej. María González"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
              />
            </label>
          </div>

          <label className={styles.field}>
            <span>Teléfono de contacto</span>
            <input
              type="tel"
              required
              placeholder="+56 9 8765 4321"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
            />
          </label>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Veterinario</span>
              <select required value={vetId} onChange={(e) => setVetId(e.target.value)}>
                <option value="">Selecciona...</option>
                {vets.map((vet) => (
                  <option key={vet.userId} value={vet.userId}>
                    {formatVetName(vet)}
                  </option>
                ))}
              </select>
            </label>
            <label className={styles.field}>
              <span>Especialidad</span>
              <select required value={specialtyId} onChange={(e) => setSpecialtyId(e.target.value)}>
                <option value="">Selecciona...</option>
                {specialties.map((specialty) => (
                  <option key={specialty.id} value={specialty.id}>
                    {specialty.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={styles.field}>
            <span>Fecha</span>
            <input
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
          </label>

          <div className={styles.row}>
            <label className={styles.field}>
              <span>Hora de inicio</span>
              <input
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
              />
            </label>
            <label className={styles.field}>
              <span>Hora de término</span>
              <input
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
              />
            </label>
          </div>

          <div className="vc-modal-actions">
            <Button type="button" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? "Guardando..." : "Guardar reserva"}
            </Button>
          </div>
        </form>
    </Modal>
  );
};