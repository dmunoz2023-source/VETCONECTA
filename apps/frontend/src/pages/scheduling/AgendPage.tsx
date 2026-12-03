import React, { useMemo, useState } from "react";
import { endOfWeek, startOfWeek } from "date-fns";
import { CalendarCog, Plus, RefreshCw } from "lucide-react";
import { useNavigate } from "react-router-dom";
import Button from "../../components/common/Button";
import PageHeader from "../../components/common/PageHeader/PageHeader";
import Notice from "../../components/feedback/Notice";
import StatusText from "../../components/feedback/StatusText";
import { useAuth } from "../../hooks/auth/useAuth";
import { usePermissions } from "../../hooks/auth/usePermissions";
import { useScheduling } from "../../hooks/scheduling/useScheduling";
import type { NewBookingPayload } from "../../types/scheduling.types";
import { ROUTES } from "../../utils/navigation";
import { formatLocalYmd } from "../../utils/scheduling";
import { AgendFilters } from "./components/AgendFilters";
import { CalendarView } from "./components/CalendarView";
import { AppointmentDetail } from "./components/Modal/AppointmentDetail";
import { NewPhoneBooking } from "./components/Modal/NewPhoneBooking";
import "../dashboard/DashboardHome.css";
import "../clients/ClientsPage.css";
import css from "./AgendPage.module.css";

interface BookingDraft {
  date?: string;
  time?: string;
  vetId?: string;
  specialtyId?: string;
}

export const AgendPage: React.FC = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const can = usePermissions();

  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [activeView, setActiveView] = useState<"week" | "day">("week");

  const visibleRange = useMemo(() => {
    if (activeView === "day") {
      const ymd = formatLocalYmd(currentDate);
      return { from: ymd, to: ymd };
    }
    return {
      from: formatLocalYmd(startOfWeek(currentDate, { weekStartsOn: 1 })),
      to: formatLocalYmd(endOfWeek(currentDate, { weekStartsOn: 1 })),
    };
  }, [currentDate, activeView]);

  const canManageAgenda = can("manageAgenda");
  const canBook = can("bookAppointment");

  const {
    events,
    vets,
    specialties,
    vetFilterOptions,
    specialtyFilterOptions,
    catalogError,
    loading,
    error,
    actionError,
    dismissActionError,
    refresh,
    searchQuery,
    setSearchQuery,
    selectedVet,
    setSelectedVet,
    selectedSpecialty,
    setSelectedSpecialty,
    selectedStatus,
    setSelectedStatus,
    hasActiveFilters,
    resetFilters,
    addBooking,
    changeStatus,
    cancel,
  } = useScheduling({
    visibleRange,
    includeBlocks: canManageAgenda,
  });

  const [bookingDraft, setBookingDraft] = useState<BookingDraft | null>(null);
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState<string | null>(null);

  const selectedEvent = useMemo(
    () => (selectedEventId ? events.find((item) => item.id === selectedEventId) ?? null : null),
    [events, selectedEventId],
  );

  const openNewBooking = (date?: string, time?: string) => {
    setBookingDraft({
      date,
      time,
      vetId: selectedVet !== "all" ? selectedVet : undefined,
      specialtyId: selectedSpecialty !== "all" ? selectedSpecialty : undefined,
    });
  };

  const handleSaveBooking = async (payload: NewBookingPayload) => {
    await addBooking(payload);
    setSuccessNotice("Cita agendada correctamente.");
  };

  const handleStatusChange = async (id: string, status: "realizada" | "no_asistio") => {
    await changeStatus(id, status);
    setSuccessNotice(
      status === "realizada"
        ? "Cita marcada como realizada."
        : "Cita marcada como no asistió.",
    );
  };

  const handleCancelAppointment = async (id: string) => {
    await cancel(id);
    setSuccessNotice("Cita cancelada y bloque horario liberado.");
  };

  return (
    <div className={`vc-dashboard ${css.page}`}>
      <PageHeader
        title="Agenda clínica"
        description="Visualiza y gestiona citas, estados de atención y bloqueos del equipo."
        actions={
          <>
            <Button
              type="button"
              className={css.actionBtn}
              onClick={() => void refresh()}
              disabled={loading}
            >
              <RefreshCw size={15} aria-hidden="true" /> Actualizar
            </Button>
            {canManageAgenda && (
              <Button
                type="button"
                className={css.actionBtn}
                onClick={() => navigate(ROUTES.agendaConfig)}
              >
                <CalendarCog size={15} aria-hidden="true" /> Configurar agenda
              </Button>
            )}
            {canBook && (
              <Button
                type="button"
                variant="primary"
                className={css.actionBtn}
                onClick={() => openNewBooking()}
              >
                <Plus size={16} aria-hidden="true" /> Agendar cita
              </Button>
            )}
          </>
        }
      />

      {/* Filtros dinámicos reactivos */}
      <AgendFilters
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedVet={selectedVet}
        onVetChange={setSelectedVet}
        selectedSpecialty={selectedSpecialty}
        onSpecialtyChange={setSelectedSpecialty}
        selectedStatus={selectedStatus}
        onStatusChange={setSelectedStatus}
        vets={vetFilterOptions}
        specialties={specialtyFilterOptions}
        hasActiveFilters={hasActiveFilters}
        onResetFilters={resetFilters}
        showBlockedLegend={canManageAgenda}
      />

      {successNotice && (
        <Notice message={successNotice} onDismiss={() => setSuccessNotice(null)} />
      )}

      {catalogError && (
        <p className="vc-modal-error" role="alert">
          {catalogError} Los filtros y la reserva telefónica quedan sin opciones.
        </p>
      )}
      {error && (
        <p className="vc-modal-error" role="alert">
          {error}
        </p>
      )}
      {actionError && (
        <Notice tone="error" message={actionError} onDismiss={dismissActionError} />
      )}

      {loading && <StatusText>Cargando citas...</StatusText>}
      {!loading && !error && events.length === 0 && (
        <div className={css.emptyBar}>
          <StatusText>
            {hasActiveFilters
              ? "No hay citas que coincidan con los filtros actuales."
              : "No hay citas para mostrar. Agenda una nueva cita o cambia de periodo."}
          </StatusText>
          {hasActiveFilters && (
            <Button type="button" onClick={resetFilters}>
              Limpiar filtros
            </Button>
          )}
        </div>
      )}

      {/* Vista principal de calendario */}
      <CalendarView
        events={events}
        currentDate={currentDate}
        activeView={activeView}
        onDateChange={setCurrentDate}
        onViewChange={setActiveView}
        onSelectEvent={(event) => setSelectedEventId(event.id)}
        onSlotClick={canBook ? (date, time) => openNewBooking(date, time) : undefined}
      />

      {/* Modal para agendar nueva cita */}
      {bookingDraft && (
        <NewPhoneBooking
          onClose={() => setBookingDraft(null)}
          onSave={handleSaveBooking}
          vets={vets}
          specialties={specialties}
          initialDate={bookingDraft.date}
          initialTime={bookingDraft.time}
          initialVetId={bookingDraft.vetId}
          initialSpecialtyId={bookingDraft.specialtyId}
        />
      )}

      {/* Modal para ver detalles y cambiar estados */}
      {selectedEvent && (
        <AppointmentDetail
          event={selectedEvent}
          canChangeStatus={
            can("updateAppointmentStatus") &&
            (user?.role !== "vet" || selectedEvent.vetId === user.id)
          }
          canCancel={can("cancelAppointment")}
          canRegisterClinicalEvent={can("registerClinicalEvent")}
          canManageAgenda={canManageAgenda}
          onClose={() => setSelectedEventId(null)}
          onStatusChange={handleStatusChange}
          onCancel={handleCancelAppointment}
        />
      )}
    </div>
  );
};

export default AgendPage;
