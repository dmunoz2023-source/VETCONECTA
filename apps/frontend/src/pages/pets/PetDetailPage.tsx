import { useState } from "react";
import { ClipboardPlus, History, Pencil, Power, PowerOff } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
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
import "./Pets.css";
import { ROUTES } from "../../utils/navigation";

/** Ficha del paciente: datos, dueño y accesos a registrar evento (I2) e historial (FR-5, FR-2). */
export default function PetDetailPage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const can = usePermissions();
  const { notice, dismiss } = useFlashNotice();
  const { pet, error, loading, deactivate, reactivate } = usePet(id);
  const [confirming, setConfirming] = useState<"deactivate" | "reactivate" | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [reactivatedNotice, setReactivatedNotice] = useState<string | null>(null);

  const closeConfirm = () => {
    setConfirming(null);
    setActionError(null);
  };

  // Baja lógica: la mascota deja de aparecer, pero su historial clínico se conserva (BR-9).
  const handleDeactivate = async () => {
    setActionError(null);
    try {
      await deactivate();
      navigate(ROUTES.pets, { state: { notice: `${pet?.name} se desactivó.` } });
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "No se pudo desactivar la mascota."));
    }
  };

  // Reactivar es editar la ficha (PATCH /v1/pets/{id}): vuelve a los listados con su historial intacto.
  const handleReactivate = async () => {
    setActionError(null);
    try {
      await reactivate();
      setConfirming(null);
      setReactivatedNotice(`${pet?.name} se reactivó.`);
    } catch (err: unknown) {
      setActionError(getErrorMessage(err, "No se pudo reactivar la mascota."));
    }
  };

  if (loading || !pet) {
    return (
      <div className="vc-dashboard">
        <PageHeader title="Ficha del paciente" />
        <Card>
          {error ? (
            <p className="vc-modal-error" role="alert">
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
    <div className="vc-dashboard">
      <PageHeader
        title={pet.name}
        description="Ficha del paciente"
        actions={
          <>
            {can("registerClinicalEvent") && (
              <Button variant="primary" onClick={() => navigate(`${ROUTES.pets}/${pet.id}/atencion`)}>
                <ClipboardPlus size={16} /> Registrar evento
              </Button>
            )}
            <Button onClick={() => navigate(`${ROUTES.pets}/${pet.id}/historial`)}>
              <History size={16} /> Historial
            </Button>
            {can("editPet") && (
              <Button onClick={() => navigate(`${ROUTES.pets}/${pet.id}/editar`)}>
                <Pencil size={16} /> Editar
              </Button>
            )}
            {can("deactivatePet") && pet.active && (
              <Button className="vc-btn-danger" onClick={() => setConfirming("deactivate")}>
                <PowerOff size={16} /> Desactivar
              </Button>
            )}
            {can("editPet") && !pet.active && (
              <Button variant="primary" onClick={() => setConfirming("reactivate")}>
                <Power size={16} /> Reactivar
              </Button>
            )}
          </>
        }
      />

      {notice && <Notice message={notice} onDismiss={dismiss} />}
      {reactivatedNotice && <Notice message={reactivatedNotice} onDismiss={() => setReactivatedNotice(null)} />}

      <PetSummary pet={pet} />

      {confirming === "deactivate" && (
        <ConfirmDialog
          title="Desactivar mascota"
          message={`¿Desactivar a ${pet.name}? Dejará de aparecer en los listados, pero su historial clínico se conserva.`}
          confirmLabel="Desactivar"
          error={actionError}
          onCancel={closeConfirm}
          onConfirm={handleDeactivate}
        />
      )}

      {confirming === "reactivate" && (
        <ConfirmDialog
          title="Reactivar mascota"
          message={`¿Reactivar a ${pet.name}? Volverá a aparecer en los listados con su historial clínico.`}
          confirmLabel="Reactivar"
          error={actionError}
          onCancel={closeConfirm}
          onConfirm={handleReactivate}
        />
      )}
    </div>
  );
}
