import React, { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import Button from "../../../../components/common/Button";
import ConfirmDialog from "../../../../components/feedback/ConfirmDialog";
import Modal from "../../../../components/feedback/Modal";
import type { CalendarEvent } from "../../../../types/scheduling.types";
import styles from "./AppointmentDetail.module.css";

interface AppointmentDetailProps {
  event: CalendarEvent;
  onClose: () => void;
  onStatusChange: (id: string, status: "realizada" | "no_asistio") => void;
  onCancel: (id: string) => void;
}

const STATUS_LABELS: Record<string, string> = {
  reservada: "Reservada",
  confirmada: "Confirmada",
  realizada: "Realizada",
  cancelada: "Cancelada",
  no_asistio: "No asistió",
  bloqueado: "Bloqueado",
};

export const AppointmentDetail: React.FC<AppointmentDetailProps> = ({
  event,
  onClose,
  onStatusChange,
  onCancel,
}) => {
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  // El backend solo permite cambiar citas activas.
  const isActive = event.status === "reservada" || event.status === "confirmada";

  const date = format(event.start, "EEEE d 'de' MMMM 'de' yyyy", { locale: es });
  const range = `${format(event.start, "HH:mm")} a ${format(event.end, "HH:mm")}`;

  // Solo se muestran los datos que la agenda realmente recibe.
  const details = [
    ["Mascota", event.patientName],
    ["Tutor", event.clientName],
    ["Teléfono", event.phone],
    ["Veterinario", event.vetName],
    ["Especialidad", event.specialtyName],
  ].filter(([, value]) => value);

  const changeStatus = (status: "realizada" | "no_asistio") => {
    onStatusChange(event.id, status);
    onClose();
  };

  if (confirmingCancel) {
    return (
      <ConfirmDialog
        title="Cancelar cita"
        message={`¿Cancelar la cita del ${date}, de ${range}? El horario quedará libre.`}
        confirmLabel="Sí, cancelar cita"
        onCancel={() => setConfirmingCancel(false)}
        onConfirm={() => {
          onCancel(event.id);
          onClose();
        }}
      />
    );
  }

  return (
    <Modal title="Detalle de la cita" onClose={onClose}>
      <div className={styles.summary}>
        <p className={styles.date}>{date}</p>
        <p className={styles.time}>{range}</p>
        <span className={styles.status} data-status={event.status}>
          {STATUS_LABELS[event.status] ?? event.status}
        </span>
      </div>

      {details.length > 0 ? (
        <dl className={styles.details}>
          {details.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className={styles.note}>Esta cita no trae datos de la mascota ni del tutor.</p>
      )}

      {isActive ? (
        <div className={styles.actions}>
          <Button type="button" variant="primary" className={styles.main} onClick={() => changeStatus("realizada")}>
            Marcar como realizada
          </Button>
          <Button type="button" onClick={() => changeStatus("no_asistio")}>
            No asistió
          </Button>
          <Button type="button" className={styles.danger} onClick={() => setConfirmingCancel(true)}>
            Cancelar cita
          </Button>
        </div>
      ) : (
        <div className="vc-modal-actions">
          <Button type="button" onClick={onClose}>
            Cerrar
          </Button>
        </div>
      )}
    </Modal>
  );
};
