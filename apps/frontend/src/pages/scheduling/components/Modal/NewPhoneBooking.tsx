import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { listVets } from "../../../../api/catalog.api";
import { getClient } from "../../../../api/clients.api";
import { getErrorMessage } from "../../../../api/http/errors";
import { fetchAvailability } from "../../../../api/scheduling.api";
import OwnerPicker from "../../../../components/clients/OwnerPicker";
import Button from "../../../../components/common/Button";
import FormField from "../../../../components/common/FormField";
import SelectField from "../../../../components/common/SelectField";
import Modal from "../../../../components/feedback/Modal";
import StatusText from "../../../../components/feedback/StatusText";
import type { Specialty, Vet } from "../../../../types/agenda.types";
import type { Pet, PetOwner } from "../../../../types/pet.types";
import type { AvailabilityBlock, NewBookingPayload } from "../../../../types/scheduling.types";
import { clinicToday, formatVetName } from "../../../../utils/agenda";
import { ROUTES } from "../../../../utils/navigation";
import { formatSlotTime } from "../../../../utils/scheduling";
import styles from "./NewPhoneBooking.module.css";

interface NewPhoneBookingProps {
  onClose: () => void;
  onSave: (payload: NewBookingPayload) => Promise<void>;
  vets: Vet[];
  specialties: Specialty[];
  initialDate?: string;
  initialTime?: string;
  initialVetId?: string;
  initialSpecialtyId?: string;
}

interface PetsState {
  ownerId: string | null;
  pets: Pet[];
  phone: string | null;
  error: string | null;
}

interface VetsState {
  specialtyId: string;
  vets: Vet[];
}

interface SlotsState {
  key: string;
  slots: AvailabilityBlock[];
  error: string | null;
}

export const NewPhoneBooking: React.FC<NewPhoneBookingProps> = ({
  onClose,
  onSave,
  vets,
  specialties,
  initialDate,
  initialTime,
  initialVetId,
  initialSpecialtyId,
}) => {
  const [selectedOwner, setSelectedOwner] = useState<PetOwner | null>(null);
  const [petsState, setPetsState] = useState<PetsState>({
    ownerId: null,
    pets: [],
    phone: null,
    error: null,
  });
  const [petId, setPetId] = useState("");

  const [specialtyId, setSpecialtyId] = useState(initialSpecialtyId ?? "");
  const [vetsState, setVetsState] = useState<VetsState>({ specialtyId: "", vets });
  const [vetUserId, setVetUserId] = useState(initialVetId ?? "");

  const [date, setDate] = useState(initialDate || clinicToday());
  const [slotsState, setSlotsState] = useState<SlotsState>({ key: "", slots: [], error: null });
  const [selectedStartTime, setSelectedStartTime] = useState("");
  const [availabilityReloadKey, setAvailabilityReloadKey] = useState(0);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleOwnerChange = (owner: PetOwner | null) => {
    setSelectedOwner(owner);
    setPetId("");
    setSubmitError(null);
  };

  useEffect(() => {
    if (!selectedOwner) return;
    const ownerId = selectedOwner.id;
    let cancelled = false;

    void getClient(ownerId)
      .then((detail) => {
        if (cancelled) return;
        const activePets = (detail.pets ?? []).filter((pet) => pet.active !== false);
        setPetsState({
          ownerId,
          pets: activePets,
          phone: detail.phone ?? null,
          error: null,
        });
        if (activePets.length === 1) {
          setPetId(activePets[0].id);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setPetsState({
            ownerId,
            pets: [],
            phone: null,
            error: getErrorMessage(err, "No se pudieron cargar las mascotas del tutor."),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedOwner]);

  useEffect(() => {
    if (!specialtyId) return;
    let cancelled = false;

    void listVets(specialtyId)
      .then((filteredVets) => {
        if (cancelled) return;
        setVetsState({ specialtyId, vets: filteredVets });
        setVetUserId((current) =>
          filteredVets.some((vet) => vet.userId === current) ? current : "",
        );
      })
      .catch(() => {
        if (!cancelled) {
          setVetsState({ specialtyId, vets });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [specialtyId, vets]);

  const slotsKey =
    vetUserId && specialtyId && date
      ? `${vetUserId}|${specialtyId}|${date}|${availabilityReloadKey}`
      : "";

  useEffect(() => {
    if (!slotsKey) return;
    let cancelled = false;

    void fetchAvailability({ vetId: vetUserId, specialtyId, from: date, to: date })
      .then((available) => {
        if (cancelled) return;
        setSlotsState({ key: slotsKey, slots: available, error: null });
        if (initialTime) {
          const matching = available.find((slot) => formatSlotTime(slot.startTime) === initialTime);
          if (matching) setSelectedStartTime(matching.startTime);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setSlotsState({
            key: slotsKey,
            slots: [],
            error: getErrorMessage(err, "No se pudo consultar la disponibilidad."),
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slotsKey, vetUserId, specialtyId, date, initialTime]);

  const loadingPets = Boolean(selectedOwner) && petsState.ownerId !== selectedOwner?.id;
  const ownerPets =
    selectedOwner && petsState.ownerId === selectedOwner.id ? petsState.pets : [];
  const ownerPhone =
    selectedOwner && petsState.ownerId === selectedOwner.id ? petsState.phone : null;
  const petsError =
    selectedOwner && petsState.ownerId === selectedOwner.id ? petsState.error : null;

  const loadingVets = Boolean(specialtyId) && vetsState.specialtyId !== specialtyId;
  const specialtyVets = specialtyId
    ? vetsState.specialtyId === specialtyId
      ? vetsState.vets
      : []
    : vets;

  const loadingSlots = Boolean(slotsKey) && slotsState.key !== slotsKey;
  const slots = slotsKey && slotsState.key === slotsKey ? slotsState.slots : [];
  const slotsError = slotsKey && slotsState.key === slotsKey ? slotsState.error : null;

  const handleSpecialtyChange = (value: string) => {
    setSpecialtyId(value);
    setSelectedStartTime("");
    setSubmitError(null);
  };

  const handleVetChange = (value: string) => {
    setVetUserId(value);
    setSelectedStartTime("");
    setSubmitError(null);
  };

  const handleDateChange = (value: string) => {
    setDate(value);
    setSelectedStartTime("");
    setSubmitError(null);
  };

  const canSubmit =
    Boolean(petId && vetUserId && specialtyId && selectedStartTime) && !submitting;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    setSubmitError(null);
    setSubmitting(true);

    try {
      await onSave({
        petId,
        vetUserId,
        specialtyId,
        startTime: selectedStartTime,
      });
      onClose();
    } catch (err: unknown) {
      const errorObj = err as { isSlotTaken?: boolean; message?: string };
      if (errorObj.isSlotTaken || errorObj.message?.includes("reservado")) {
        setSubmitError(
          "Conflicto de horario (HTTP 409): el bloque seleccionado ya fue reservado. Se actualizó la disponibilidad para que elijas otro horario.",
        );
        setSelectedStartTime("");
        setAvailabilityReloadKey((prev) => prev + 1);
      } else {
        setSubmitError(errorObj.message || "No se pudo registrar la cita.");
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.modalWrap}>
      <Modal title="Agendar cita" onClose={onClose}>
        <form onSubmit={handleSubmit} className="vc-modal-form">
          {submitError && (
            <div className="vc-modal-error" role="alert">
              {submitError}
            </div>
          )}

          <OwnerPicker value={selectedOwner} onChange={handleOwnerChange} />

          {selectedOwner && (
            <div className={styles.ownerMeta}>
              {ownerPhone && (
                <span className={styles.phoneBadge}>Tel: {ownerPhone}</span>
              )}
              {loadingPets && <StatusText>Cargando mascotas...</StatusText>}
              {petsError && (
                <p className="vc-modal-error" role="alert">
                  {petsError}
                </p>
              )}
              {!loadingPets && !petsError && ownerPets.length === 0 && (
                <div className={styles.emptyPets}>
                  <span>Este tutor no tiene mascotas activas registradas.</span>
                  <Link
                    to={`${ROUTES.petNew}?clientId=${selectedOwner.id}`}
                    onClick={onClose}
                    className={styles.addPetLink}
                  >
                    Registrar mascota →
                  </Link>
                </div>
              )}
              {!loadingPets && ownerPets.length > 0 && (
                <SelectField
                  label="Paciente (Mascota)"
                  value={petId}
                  onChange={(e) => setPetId(e.target.value)}
                  placeholder="Selecciona una mascota..."
                  options={ownerPets.map((pet) => ({
                    value: pet.id,
                    label: `${pet.name}${pet.breed ? ` (${pet.breed})` : ""}`,
                  }))}
                  required
                />
              )}
            </div>
          )}

          <div className={styles.row}>
            <SelectField
              label="Especialidad"
              value={specialtyId}
              onChange={(e) => handleSpecialtyChange(e.target.value)}
              placeholder="Selecciona especialidad..."
              options={specialties.map((specialty) => ({
                value: specialty.id,
                label: `${specialty.name} (${specialty.durationMinutes} min)`,
              }))}
              required
            />

            <SelectField
              label="Veterinario"
              value={vetUserId}
              onChange={(e) => handleVetChange(e.target.value)}
              placeholder={loadingVets ? "Cargando..." : "Selecciona veterinario..."}
              disabled={loadingVets}
              options={specialtyVets.map((vet) => ({
                value: vet.userId,
                label: formatVetName(vet),
              }))}
              required
            />
          </div>

          {specialtyId && !loadingVets && specialtyVets.length === 0 && (
            <StatusText>
              No hay veterinarios asignados a esta especialidad.
            </StatusText>
          )}

          <FormField
            label="Fecha"
            type="date"
            min={clinicToday()}
            value={date}
            onChange={(e) => handleDateChange(e.target.value)}
            required
          />

          <div className={styles.slotsSection}>
            <span className={styles.slotsLabel}>Horarios disponibles</span>

            {(!specialtyId || !vetUserId || !date) && (
              <p className={styles.slotsHint}>
                Elige especialidad, veterinario y fecha para ver los bloques libres.
              </p>
            )}

            {specialtyId && vetUserId && date && loadingSlots && (
              <StatusText>Consultando disponibilidad...</StatusText>
            )}

            {specialtyId && vetUserId && date && !loadingSlots && slotsError && (
              <p className="vc-modal-error" role="alert">
                {slotsError}
              </p>
            )}

            {specialtyId &&
              vetUserId &&
              date &&
              !loadingSlots &&
              !slotsError &&
              slots.length === 0 && (
                <StatusText>No hay bloques disponibles para esta fecha.</StatusText>
              )}

            {specialtyId && vetUserId && date && !loadingSlots && slots.length > 0 && (
              <div className={styles.slotsGrid} role="group" aria-label="Bloques disponibles">
                {slots.map((slot) => {
                  const isSelected = selectedStartTime === slot.startTime;
                  return (
                    <button
                      key={slot.startTime}
                      type="button"
                      aria-pressed={isSelected}
                      className={`${styles.slotChip} ${
                        isSelected ? styles.slotChipSelected : ""
                      }`}
                      onClick={() => {
                        setSelectedStartTime(slot.startTime);
                        setSubmitError(null);
                      }}
                    >
                      {formatSlotTime(slot.startTime)} – {formatSlotTime(slot.endTime)}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="vc-modal-actions">
            <Button type="button" onClick={onClose} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={!canSubmit}>
              {submitting ? "Guardando..." : "Guardar reserva"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
