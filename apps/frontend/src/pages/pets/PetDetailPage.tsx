import { useState } from "react";
import { ClipboardPlus, History, Pencil, Power, PowerOff } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import BackButton from "../../components/common/BackButton/BackButton";
import Button from "../../components/common/Button";
import Card from "../../components/common/Card";
import PageHeader from "../../components/common/PageHeader/PageHeader";
import ConfirmDialog from "../../components/feedback/ConfirmDialog";
import Notice from "../../components/feedback/Notice";
import StatusText from "../../components/feedback/StatusText";
import { getErrorMessage } from "../../api/http/errors";
import { useFlashNotice } from "../../hooks/common/useFlashNotice";
import { usePermissions } from "../../hooks/auth/usePermissions";
import { usePet } from "../../hooks/pets/usePet";
import PetSummary from "./PetSummary";
import css from "./PetDetailPage.module.css";
import { petClinicalEventPath, petClinicalHistoryPath, ROUTES } from "../../utils/navigation";

/** Patient file: data, owner and shortcuts to register an event (I2) and the clinical record (FR-5, FR-2). */
export default function PetDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const can = usePermissions();
  const { notice, dismiss } = useFlashNotice();
  const { pet, error, loading, deactivate, reactivate } = usePet(id);
  const [confirming, setConfirming] = useState(false);
  const [deactivateError, setDeactivateError] = useState<string | null>(null);
  const [reactivateError, setReactivateError] = useState<string | null>(null);
  const [reactivating, setReactivating] = useState(false);
  const [reactivatedNotice, setReactivatedNotice] = useState<string | null>(null);

  const closeConfirm = () => {
    setConfirming(false);
    setDeactivateError(null);
  };

  // Soft delete: the pet stops showing up, but its clinical record is kept (BR-9).
  const handleDeactivate = async () => {
    setDeactivateError(null);
    try {
      await deactivate();
      navigate(ROUTES.pets, { state: { notice: `${pet?.name} se desactivó.` } });
    } catch (err: unknown) {
      setDeactivateError(getErrorMessage(err, "No se pudo desactivar la mascota."));
    }
  };

  // Reactivación (solo admin): PATCH /v1/pets/{id} con { active: true }.
  // El botón queda deshabilitado mientras la petición está en curso para evitar el doble clic.
  const handleReactivate = async () => {
    if (reactivating) return;
    setReactivating(true);
    setReactivateError(null);
    setReactivatedNotice(null);
    try {
      await reactivate();
      setReactivatedNotice(`${pet?.name} se reactivó.`);
    } catch (err: unknown) {
      setReactivateError(getErrorMessage(err, "No se pudo reactivar la mascota."));
    } finally {
      setReactivating(false);
    }
  };

  if (loading || !pet) {
    return (
      <div className={css.page}>
        <BackButton to={ROUTES.pets} label="Volver a pacientes" />
        <PageHeader title="Ficha del paciente" />
        <Card>
          {error ? (
            <p className={css.error} role="alert">
              {error}
            </p>
          ) : (
            <StatusText>Cargando...</StatusText>
          )}
        </Card>
      </div>
    );
  }

  return (
    <div className={css.page}>
      <BackButton to={ROUTES.pets} label="Volver a pacientes" />
      <PageHeader
        title={pet.name}
        description="Ficha del paciente"
        actions={
          <>
            {can("registerClinicalEvent") && (
              <Button variant="primary" onClick={() => navigate(petClinicalEventPath(pet.id))}>
                <ClipboardPlus size={16} /> Registrar evento
              </Button>
            )}
            {can("viewClinicalHistory") && (
              <Button onClick={() => navigate(petClinicalHistoryPath(pet.id))}>
                <History size={16} /> Historial
              </Button>
            )}
            {can("editPet") && (
              <Button onClick={() => navigate(`${ROUTES.pets}/${pet.id}/edit`)}>
                <Pencil size={16} /> Editar
              </Button>
            )}
            {can("deactivatePet") && pet.active && (
              <Button className="vc-btn-danger-quiet" onClick={() => setConfirming(true)}>
                <PowerOff size={16} /> Desactivar
              </Button>
            )}
            {can("reactivatePet") && !pet.active && (
              <Button variant="primary" onClick={handleReactivate} disabled={reactivating}>
                <Power size={16} /> {reactivating ? "Reactivando..." : "Reactivar"}
              </Button>
            )}
          </>
        }
      />

      {notice && <Notice message={notice} onDismiss={dismiss} />}
      {reactivatedNotice && <Notice message={reactivatedNotice} onDismiss={() => setReactivatedNotice(null)} />}
      {reactivateError && (
        <Notice tone="error" message={reactivateError} onDismiss={() => setReactivateError(null)} />
      )}

      <PetSummary pet={pet} />

      {confirming && (
        <ConfirmDialog
          title="Desactivar mascota"
          message={`¿Desactivar a ${pet.name}? Dejará de aparecer en los listados, pero su historial clínico se conserva.`}
          confirmLabel="Desactivar"
          error={deactivateError}
          onCancel={closeConfirm}
          onConfirm={handleDeactivate}
        />
      )}
    </div>
  );
}
