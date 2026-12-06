import { useEffect, useMemo, useState } from "react";
import {
  disconnectGoogleCalendar,
  getCalendarEvents,
  getCalendarStatus,
  getGoogleCalendarConnectUrl,
} from "../services/calendarService.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const weekdayLabels = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function dateKey(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function taskDateKey(value) {
  if (!value) return null;
  const match = String(value).slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function eventDateKey(event) {
  if (!event.start) return null;
  if (event.allDay) return String(event.start).slice(0, 10);
  const date = new Date(event.start);
  return Number.isNaN(date.getTime()) ? null : dateKey(date);
}

function monthLabel(date) {
  return new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric" }).format(date);
}

function makeVisibleDays(month) {
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  const mondayOffset = (first.getDay() + 6) % 7;
  const gridStart = new Date(first.getTime() - mondayOffset * DAY_MS);
  return Array.from({ length: 42 }, (_, index) => new Date(gridStart.getTime() + index * DAY_MS));
}

function formatEventTime(event) {
  if (event.allDay || !event.start) return "All day";
  const date = new Date(event.start);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, { hour: "numeric", minute: "2-digit" }).format(date);
}

export default function TaskCalendar({ tasks }) {
  const [month, setMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));
  const [events, setEvents] = useState([]);
  const [calendarStatus, setCalendarStatus] = useState({ connected: false, email: null });
  const [isLoading, setIsLoading] = useState(true);
  const [isDisconnecting, setIsDisconnecting] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const days = useMemo(() => makeVisibleDays(month), [month]);

  useEffect(() => {
    let active = true;
    async function loadCalendar() {
      setIsLoading(true);
      setError("");
      try {
        const status = await getCalendarStatus();
        if (!active) return;
        setCalendarStatus(status);
        if (status.connected) {
          const start = new Date(days[0].getFullYear(), days[0].getMonth(), days[0].getDate());
          const last = days[days.length - 1];
          const end = new Date(last.getFullYear(), last.getMonth(), last.getDate() + 1);
          const result = await getCalendarEvents(start.toISOString(), end.toISOString());
          if (active) setEvents(result.events || []);
        } else {
          setEvents([]);
        }
      } catch (loadError) {
        if (active) {
          setEvents([]);
          setError(loadError.message || "Could not load your calendar.");
        }
      } finally {
        if (active) setIsLoading(false);
      }
    }
    loadCalendar();
    return () => { active = false; };
  }, [days]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("calendar") === "connected") setNotice("Google Calendar connected.");
    if (params.get("calendar") === "error") {
      const reason = params.get("reason");
      setError(reason === "denied"
        ? "Google Calendar access was not granted. You can still use your task calendar."
        : "Google Calendar could not be connected. Please try again.");
    }
    if (params.has("calendar")) {
      params.delete("calendar");
      params.delete("reason");
      const query = params.toString();
      window.history.replaceState({}, "", `${window.location.pathname}${query ? `?${query}` : ""}${window.location.hash}`);
    }
  }, []);

  const itemsByDate = useMemo(() => {
    const grouped = new Map();
    const add = (key, item) => {
      if (!key) return;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key).push(item);
    };
    tasks.forEach((task) => add(taskDateKey(task.due_date), { type: "task", id: task.id, title: task.title, priority: task.priority, status: task.status }));
    events.forEach((event) => add(eventDateKey(event), { ...event, type: "event" }));
    return grouped;
  }, [events, tasks]);

  async function handleDisconnect() {
    setIsDisconnecting(true);
    setError("");
    try {
      await disconnectGoogleCalendar();
      setCalendarStatus({ connected: false, email: null });
      setEvents([]);
      setNotice("Google Calendar disconnected. Your TaskPilot tasks are still here.");
    } catch (disconnectError) {
      setError(disconnectError.message || "Could not disconnect Google Calendar.");
    } finally {
      setIsDisconnecting(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold text-slate-900">Calendar</h2>
          <p className="mt-1 text-sm text-slate-600">Your due-date tasks{calendarStatus.connected ? " and Google Calendar events" : ""}.</p>
        </div>
        {calendarStatus.connected ? (
          <div className="flex flex-wrap items-center gap-2">
            {calendarStatus.email && <span className="text-sm text-slate-600">Connected: {calendarStatus.email}</span>}
            <button type="button" onClick={handleDisconnect} disabled={isDisconnecting} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">
              {isDisconnecting ? "Disconnecting…" : "Disconnect Google Calendar"}
            </button>
          </div>
        ) : (
          <a href={getGoogleCalendarConnectUrl()} className="rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white hover:bg-violet-700">
            Connect Google Calendar
          </a>
        )}
      </div>

      {notice && <p className="mb-3 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-semibold text-slate-900">{monthLabel(month)}</h3>
        <div className="flex gap-2">
          <button type="button" aria-label="Previous month" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() - 1, 1))} className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50">←</button>
          <button type="button" onClick={() => setMonth(new Date(new Date().getFullYear(), new Date().getMonth(), 1))} className="rounded-md border border-slate-300 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">Today</button>
          <button type="button" aria-label="Next month" onClick={() => setMonth((current) => new Date(current.getFullYear(), current.getMonth() + 1, 1))} className="rounded-md border border-slate-300 px-3 py-1.5 text-slate-700 hover:bg-slate-50">→</button>
        </div>
      </div>

      <div className="grid grid-cols-7 border-l border-t border-slate-200">
        {weekdayLabels.map((label) => <div key={label} className="border-b border-r border-slate-200 bg-slate-50 px-1 py-2 text-center text-xs font-semibold text-slate-600 sm:text-sm">{label}</div>)}
        {days.map((day) => {
          const key = dateKey(day);
          const isCurrentMonth = day.getMonth() === month.getMonth();
          const isToday = key === dateKey(new Date());
          const items = itemsByDate.get(key) || [];
          return (
            <div key={key} className={`min-h-24 border-b border-r border-slate-200 p-1 sm:min-h-32 sm:p-2 ${isCurrentMonth ? "bg-white" : "bg-slate-50"}`}>
              <span className={`mb-1 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs ${isToday ? "bg-violet-600 font-bold text-white" : isCurrentMonth ? "text-slate-700" : "text-slate-400"}`}>{day.getDate()}</span>
              <div className="space-y-1">
                {items.slice(0, 3).map((item) => item.type === "task" ? (
                  <div key={`task-${item.id}`} title={`${item.title} · ${item.priority} priority`} className="truncate rounded bg-violet-100 px-1 py-0.5 text-[10px] font-medium text-violet-800 sm:text-xs">Task: {item.title}</div>
                ) : (
                  <a key={`event-${item.id}`} href={item.htmlLink || undefined} target={item.htmlLink ? "_blank" : undefined} rel="noreferrer" title={`${formatEventTime(item)} · ${item.title}`} className="block truncate rounded bg-sky-100 px-1 py-0.5 text-[10px] font-medium text-sky-800 hover:bg-sky-200 sm:text-xs">{formatEventTime(item) !== "All day" ? `${formatEventTime(item)} ` : ""}{item.title}</a>
                ))}
                {items.length > 3 && <p className="text-[10px] text-slate-500">+{items.length - 3} more</p>}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-violet-200" />TaskPilot task</span>
        <span><i className="mr-1 inline-block h-2.5 w-2.5 rounded-sm bg-sky-200" />Google Calendar event</span>
        {isLoading && <span>Loading calendar…</span>}
      </div>
    </section>
  );
}
