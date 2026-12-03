import React from "react";
import {
  addDays,
  addWeeks,
  differenceInMinutes,
  eachDayOfInterval,
  endOfWeek,
  format,
  getWeek,
  isSameDay,
  isToday,
  startOfWeek,
  subDays,
  subWeeks,
} from "date-fns";
import { es } from "date-fns/locale";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Button from "../../../components/common/Button";
import IconButton from "../../../components/common/IconButton";
import type { CalendarEvent } from "../../../types/scheduling.types";
import {
  formatLocalYmd,
  getStatusMeta,
  layoutOverlappingEvents,
} from "../../../utils/scheduling";
import styles from "./CalendarView.module.css";

interface CalendarViewProps {
  events: CalendarEvent[];
  currentDate: Date;
  activeView: "week" | "day";
  onDateChange: (date: Date) => void;
  onViewChange: (view: "week" | "day") => void;
  onSelectEvent?: (event: CalendarEvent) => void;
  onSlotClick?: (dateYmd: string, timeHm: string) => void;
}

const START_HOUR = 7;
const END_HOUR = 21;
const HOURS = Array.from({ length: END_HOUR - START_HOUR + 1 }, (_, i) => i + START_HOUR);
const HOUR_HEIGHT = 64;

export const CalendarView: React.FC<CalendarViewProps> = ({
  events,
  currentDate,
  activeView,
  onDateChange,
  onViewChange,
  onSelectEvent,
  onSlotClick,
}) => {
  const weekStart = startOfWeek(currentDate, { weekStartsOn: 1 });
  const weekEnd = endOfWeek(currentDate, { weekStartsOn: 1 });
  const days =
    activeView === "week"
      ? eachDayOfInterval({ start: weekStart, end: weekEnd })
      : [currentDate];
  const weekNumber = getWeek(currentDate, { weekStartsOn: 1 });

  const now = new Date();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const startRangeMinutes = START_HOUR * 60;
  const endRangeMinutes = (END_HOUR + 1) * 60;
  const nowTop =
    nowMinutes >= startRangeMinutes && nowMinutes <= endRangeMinutes
      ? ((nowMinutes - startRangeMinutes) / 60) * HOUR_HEIGHT
      : null;

  const allDayEvents = events.filter(
    (event) => event.isAllDay && days.some((day) => isSameDay(event.start, day)),
  );
  const timedEvents = events.filter((event) => !event.isAllDay);

  const handlePrev = () => {
    onDateChange(activeView === "week" ? subWeeks(currentDate, 1) : subDays(currentDate, 1));
  };

  const handleNext = () => {
    onDateChange(activeView === "week" ? addWeeks(currentDate, 1) : addDays(currentDate, 1));
  };

  const getEventStyle = (
    event: CalendarEvent,
    column: number,
    totalColumns: number,
  ): React.CSSProperties => {
    const startMinutes = event.start.getHours() * 60 + event.start.getMinutes();
    const durationMinutes = Math.max(15, differenceInMinutes(event.end, event.start));
    const top = ((startMinutes - startRangeMinutes) / 60) * HOUR_HEIGHT;
    const height = (durationMinutes / 60) * HOUR_HEIGHT;
    const meta = getStatusMeta(event.status);

    return {
      top: `${Math.max(0, top)}px`,
      height: `${Math.max(30, height)}px`,
      left: `calc(${(column / totalColumns) * 100}% + 2px)`,
      width: `calc(${(1 / totalColumns) * 100}% - 4px)`,
      backgroundColor: meta.bg,
      borderColor: meta.border,
      borderLeftColor: meta.border,
      color: meta.text,
      opacity: event.status === "cancelada" ? 0.65 : 1,
      backgroundImage:
        event.status === "bloqueado"
          ? "repeating-linear-gradient(45deg, transparent, transparent 8px, rgba(142, 78, 219, 0.08) 8px, rgba(142, 78, 219, 0.08) 16px)"
          : "none",
    };
  };

  const handleCardKeyDown = (e: React.KeyboardEvent, event: CalendarEvent) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      onSelectEvent?.(event);
    }
  };

  return (
    <section className={`vc-card ${styles.calendarCard}`} aria-label="Calendario de citas">
      {/* Barra superior de navegación y vista */}
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Button type="button" onClick={() => onDateChange(new Date())}>
            Hoy
          </Button>
          <div className={styles.navGroup}>
            <IconButton label="Periodo anterior" onClick={handlePrev}>
              <ChevronLeft size={18} />
            </IconButton>
            <IconButton label="Periodo siguiente" onClick={handleNext}>
              <ChevronRight size={18} />
            </IconButton>
          </div>
          <h2 className={styles.title}>
            {format(
              currentDate,
              activeView === "week" ? "MMMM yyyy" : "EEEE d 'de' MMMM, yyyy",
              { locale: es },
            )}
          </h2>
        </div>

        <div className={styles.viewSwitcher} role="group" aria-label="Cambiar vista">
          <button
            type="button"
            aria-pressed={activeView === "week"}
            className={activeView === "week" ? styles.activeView : ""}
            onClick={() => onViewChange("week")}
          >
            Semana
          </button>
          <button
            type="button"
            aria-pressed={activeView === "day"}
            className={activeView === "day" ? styles.activeView : ""}
            onClick={() => onViewChange("day")}
          >
            Día
          </button>
        </div>
      </div>

      {/* Contenedor scrollable horizontal en tablet/pantallas angostas */}
      <div className={styles.calendarScroll}>
        <div
          className={`${styles.calendarInner} ${
            activeView === "week" ? styles.weekMinWidth : ""
          }`}
        >
          {/* Cabecera de Días */}
          <div
            className={styles.daysHeader}
            style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}
          >
            <div className={styles.weekBadge}>S {weekNumber}</div>
            {days.map((day) => {
              const current = isToday(day);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  className={styles.dayColHeader}
                  onClick={() => {
                    onDateChange(day);
                    if (activeView === "week") onViewChange("day");
                  }}
                  title={
                    activeView === "week"
                      ? `Ver día ${format(day, "d 'de' MMMM", { locale: es })}`
                      : undefined
                  }
                >
                  <span className={styles.dayName}>
                    {format(day, "EEE", { locale: es })}
                  </span>
                  <span
                    className={`${styles.dayNumber} ${
                      current ? styles.todayNumber : ""
                    }`}
                  >
                    {format(day, "d")}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Fila de bloqueos de día completo */}
          {allDayEvents.length > 0 && (
            <div
              className={styles.allDayRow}
              style={{ gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))` }}
            >
              <div className={styles.allDayLabel}>Todo el día</div>
              {days.map((day) => {
                const dayAllDay = allDayEvents.filter((event) => isSameDay(event.start, day));
                return (
                  <div key={day.toISOString()} className={styles.allDayCell}>
                    {dayAllDay.map((event) => (
                      <button
                        key={event.id}
                        type="button"
                        className={styles.allDayCard}
                        onClick={() => onSelectEvent?.(event)}
                        title={`${event.title}${event.vetName ? ` · ${event.vetName}` : ""}`}
                      >
                        {event.title}
                        {event.vetName ? ` · ${event.vetName}` : ""}
                      </button>
                    ))}
                  </div>
                );
              })}
            </div>
          )}

          {/* Grilla Horaria */}
          <div className={styles.gridBody}>
            <div className={styles.timeColumn}>
              {HOURS.map((hour) => (
                <div key={hour} className={styles.timeSlotLabel}>
                  {`${String(hour).padStart(2, "0")}:00`}
                </div>
              ))}
            </div>

            <div
              className={styles.daysGrid}
              style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
            >
              {days.map((day) => {
                const dayYmd = formatLocalYmd(day);
                const dayEvents = timedEvents.filter((event) => isSameDay(event.start, day));
                const positionedEvents = layoutOverlappingEvents(dayEvents);
                const showNowIndicator = isToday(day) && nowTop !== null;

                return (
                  <div
                    key={day.toISOString()}
                    className={styles.dayColumn}
                    style={{ height: `${HOURS.length * HOUR_HEIGHT}px` }}
                  >
                    {HOURS.map((hour) => {
                      const timeHm = `${String(hour).padStart(2, "0")}:00`;
                      return onSlotClick ? (
                        <button
                          key={hour}
                          type="button"
                          className={`${styles.gridHourSlot} ${styles.gridHourBtn}`}
                          onClick={() => onSlotClick(dayYmd, timeHm)}
                          aria-label={`Agendar el ${dayYmd} a las ${timeHm}`}
                        />
                      ) : (
                        <div key={hour} className={styles.gridHourSlot} />
                      );
                    })}

                    {showNowIndicator && (
                      <div
                        className={styles.nowLine}
                        style={{ top: `${nowTop}px` }}
                        aria-hidden="true"
                      >
                        <span className={styles.nowDot} />
                      </div>
                    )}

                    {positionedEvents.map(({ event, column, totalColumns }) => {
                      const meta = getStatusMeta(event.status);
                      const timeLabel = `${format(event.start, "HH:mm")} - ${format(
                        event.end,
                        "HH:mm",
                      )}`;
                      const summaryTitle = [
                        event.title,
                        timeLabel,
                        meta.label,
                        event.vetName,
                      ]
                        .filter(Boolean)
                        .join(" · ");
                      const durationMinutes = Math.max(
                        15,
                        differenceInMinutes(event.end, event.start),
                      );
                      const showVet = durationMinutes >= 45 && Boolean(event.vetName);

                      return (
                        <div
                          key={event.id}
                          role="button"
                          tabIndex={0}
                          className={styles.eventCard}
                          style={getEventStyle(event, column, totalColumns)}
                          onClick={() => onSelectEvent?.(event)}
                          onKeyDown={(e) => handleCardKeyDown(e, event)}
                          title={summaryTitle}
                        >
                          <div className={styles.eventTitle}>{event.title}</div>
                          <div className={styles.eventTime}>
                            {timeLabel} | {meta.label}
                          </div>
                          {showVet && (
                            <div className={styles.eventVet}>{event.vetName}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
