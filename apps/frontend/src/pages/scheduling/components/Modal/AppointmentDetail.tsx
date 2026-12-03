import React, { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { CalendarCog, ClipboardPlus, PawPrint } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Button from "../../../../components/common/Button";
import DetailList, { type DetailItem } from "../../../../components/common/DetailList";
import StatusBadge from "../../../../components/common/StatusBadge";
import Modal from "../../../../components/feedback/Modal";
import type { CalendarEvent } from "../../../../types/scheduling.types";
import {
  petClinicalEventPath,
  petDetailPath,
  ROUTES,
} from "../../../../utils/navigation";
import { getStatusMeta, isActiveAppointmentStatus } from "../../../../utils/scheduling";
import styles from "./AppointmentDetail.module.css";

interface AppointmentDetailProps {
  event: CalendarEvent;
  canChangeStatus: boolean;
  canCancel: boolean;
  canRegisterClinicalEvent: boolean;
  canManageAgenda: boolean;
  onClose: () => void;
  onStatusChange: (id: string, status: "realizada" | "no_asistio") => Promise<void>;
  onCancel: (id: string) => Promise<void>;
}

export const AppointmentDetail: React.FC<AppointmentDetailProps> = ({
  event,
  canChangeStatus,
  canCancel,
  canRegisterClinicalEvent,
  canManageAgenda,
  onClose,
  onStatusChange,
  onCancel,
}) => {
  const navigate = useNavigate();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [busy, setBusy] = useState<"realizada" | "no_asistio" | "cancel" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const isBlocked = event.status === "bloqueado";
  const isActive = isActiveAppointmentStatus(event.status);
  const meta = getStatusMeta(event.status);
  const dateLabel = format(event.start, "EEEE d 'de' MMMM, yyyy", { locale: es });
  const timeLabel = event.isAllDay
    ? "Día completo"
    : `${format(event.start, "HH:mm")} - ${format(event.end, "HH:mm")}`;

  const detailItems: DetailItem[] = isBlocked
    ? [
        { label: "Fecha", value: dateLabel },
        { label: "Horario", value: timeLabel },
        { label: "Veterinario", value: event.vetName || "Sin especificar" },
        { label: "Motivo", value: event.blockReason || event.title },
        ...(event.blockNotes ? [{ label: "Notas", value: event.blockNotes }] : []),
      ]
    : [
        { label: "Fecha", value: dateLabel },
        { label: "Horario", value: timeLabel },
        { label: "Paciente (Mascota)", value: event.patientName || "Sin información" },
        { label: "Tutor / Cliente", value: event.clientName || "Sin información" },
        {
          label: "Teléfono de contacto",
          value: event.phone ? (
            <a className={styles.phoneLink} href={`tel:${event.phone}`}>
              {event.phone}
            </a>
          ) : (
            "Sin teléfono"
          ),
        },
        { label: "Veterinario asignado", value: event.vetName || "Sin asignar" },
        { label: "Especialidad", value: event.specialtyName || "Sin especificar" },
      ];

  const handleStatus = async (nextStatus: "realizada" | "no_asistio") => {
    setActionError(null);
    setBusy(nextStatus);
    try {
      await onStatusChange(event.id, nextStatus);
      onClose();
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : "No se pudo actualizar el estado de la cita.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleConfirmCancel = async () => {
    setActionError(null);
    setBusy("cancel");
    try {
      await onCancel(event.id);
      onClose();
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : "No se pudo cancelar la cita.");
    } finally {
      setBusy(null);
    }
  };

  const goTo = (path: string) => {
    onClose();
    navigate(path);
  };

  const showQuickLinks =
    (!isBlocked && Boolean(event.petId)) || (isBlocked && canManageAgenda);

  return (
    <div className={styles.modalWrap}>
      <Modal title={event.title} onClose={onClose}>
        <div className={styles.content}>
          <div className={styles.statusRow}>
            <StatusBadge
              label={meta.label}
              background={meta.badgeBg}
              color={meta.badgeColor}
            />
          </div>

          <DetailList items={detailItems} />

          {showQuickLinks && (
            <div className={styles.quickLinks}>
              {!isBlocked && event.petId && (
                <>
                  <Button
                    type="button"
                    className={styles.inlineBtn}
                    onClick={() => goTo(petDetailPath(event.petId!))}
                  >
                    <PawPrint size={15} aria-hidden="true" /> Ver ficha
                  </Button>
                  {canRegisterClinicalEvent && (
                    <Button
                      type="button"
                      variant="primary"
                      className={styles.inlineBtn}
                      onClick={() => goTo(petClinicalEventPath(event.petId!))}
                    >
                      <ClipboardPlus size={15} aria-hidden="true" /> Registrar atención
                    </Button>
                  )}
                </>
              )}

              {isBlocked && canManageAgenda && (
                <Button
                  type="button"
                  className={styles.inlineBtn}
                  onClick={() => goTo(ROUTES.agendaConfig)}
                >
                  <CalendarCog size={15} aria-hidden="true" /> Gestionar en Config. de agenda
                </Button>
              )}
            </div>
          )}

          {actionError && (
            <div className="vc-modal-error" role="alert">
              {actionError}
            </div>
          )}

          {isActive && confirmingCancel && (
            <div className={styles.confirmBox} role="alertdialog" aria-label="Confirmar cancelación">
              <p className={styles.confirmText}>
                ¿Cancelar esta cita? El bloque horario quedará libre nuevamente.
              </p>
              <div className={styles.confirmActions}>
                <Button
                  type="button"
                  onClick={() => setConfirmingCancel(false)}
                  disabled={busy !== null}
                >
                  Mantener cita
                </Button>
                <Button
                  type="button"
                  className={styles.dangerSolidBtn}
                  onClick={handleConfirmCancel}
                  disabled={busy !== null}
                >
                  {busy === "cancel" ? "Cancelando..." : "Confirmar cancelación"}
                </Button>
              </div>
            </div>
          )}

          <div className={styles.footer}>
            {isActive && !confirmingCancel && (
              <div className={styles.primaryActions}>
                {canChangeStatus && (
                  <>
                    <Button
                      type="button"
                      className={styles.successBtn}
                      disabled={busy !== null}
                      onClick={() => handleStatus("realizada")}
                    >
                      {busy === "realizada" ? "Guardando..." : "Marcar Realizada"}
                    </Button>
                    <Button
                      type="button"
                      className={styles.warningBtn}
                      disabled={busy !== null}
                      onClick={() => handleStatus("no_asistio")}
                    >
                      {busy === "no_asistio" ? "Guardando..." : "No Asistió"}
                    </Button>
                  </>
                )}
                {canCancel && (
                  <Button
                    type="button"
                    className={styles.dangerBtn}
                    disabled={busy !== null}
                    onClick={() => setConfirmingCancel(true)}
                  >
                    Cancelar Cita
                  </Button>
                )}
              </div>
            )}

            <Button type="button" onClick={onClose} disabled={busy !== null}>
              Cerrar
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
};
