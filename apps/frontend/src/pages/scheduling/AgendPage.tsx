import React, { useState } from "react";
import { AgendFilters } from "./components/AgendFilters";
import { CalendarView } from "./components/CalendarView";
import { NewPhoneBooking } from "./components/Modal/NewPhoneBooking";
import { AppointmentDetail } from "./components/Modal/AppointmentDetail";
import Notice from "../../components/feedback/Notice";
import StatusText from "../../components/feedback/StatusText";
import { useScheduling } from "../../hooks/scheduling/useScheduling";
import { useVets } from "../../hooks/catalog/useVets";
import { useSpecialties } from "../../hooks/catalog/useSpecialties";
import type { CalendarEvent } from "../../types/scheduling.types";
import css from "./AgendPage.module.css";

export const AgendPage: React.FC = () => {
  const {
    events,
    loading,
    error,
    actionError,
    dismissActionError,
    searchQuery,
    setSearchQuery,
    selectedVet,
    setSelectedVet,
    selectedSpecialty,
    setSelectedSpecialty,
    selectedStatus,
    setSelectedStatus,
    addBooking,
    changeStatus,
    cancel,
  } = useScheduling();
  // [FIX-N4] Opciones reales del catálogo para filtros y reserva (DEF-M1-002, punto 2).
  const { vets, error: vetsError } = useVets();
  const { specialties, error: specialtiesError } = useSpecialties();
  const catalogError = vetsError ?? specialtiesError;

  const [isNewBookingOpen, setIsNewBookingOpen] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  return (
    <div className={css.container}>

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
        vets={vets}
        specialties={specialties}
      />

      {/* Estados de la petición (Panel web §5): carga, error y vacío; el éxito es el calendario */}
      {loading && <StatusText>Cargando citas...</StatusText>}
      {!loading && !error && events.length === 0 && (
        <StatusText>No hay citas para mostrar. Agenda una nueva o ajusta los filtros.</StatusText>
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
      {actionError && <Notice tone="error" message={actionError} onDismiss={dismissActionError} />}

      {/* Vista principal de calendario (Semana/Día con distinción de colores) */}
      <CalendarView
        events={events}
        onAddEventClick={() => setIsNewBookingOpen(true)}
        onSelectEvent={(event) => setSelectedEvent(event)}
      />

      {/* Modal para agendar nueva cita (Reserva telefónica con manejo de error 409) */}
      {isNewBookingOpen && (
        <NewPhoneBooking
          onClose={() => setIsNewBookingOpen(false)}
          onSave={addBooking}
          vets={vets}
          specialties={specialties}
        />
      )}

      {/* Modal para ver detalles y cambiar estados */}
      {selectedEvent && (
        <AppointmentDetail
          event={selectedEvent}
          onClose={() => setSelectedEvent(null)}
          onStatusChange={changeStatus}
          onCancel={cancel}
        />
      )}
    </div>
  );
};

export default AgendPage;