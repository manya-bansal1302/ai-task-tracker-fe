import { apiRequest, API_BASE_URL } from "./api.js";

export function getCalendarStatus() {
  return apiRequest("/auth/calendar/google/status", {}, true);
}

export function getCalendarEvents(timeMin, timeMax) {
  const query = new URLSearchParams({ timeMin, timeMax });
  return apiRequest(`/auth/calendar/google/events?${query}`, {}, true);
}

export function disconnectGoogleCalendar() {
  return apiRequest("/auth/calendar/google", { method: "DELETE" }, true);
}

export function getGoogleCalendarConnectUrl() {
  return `${API_BASE_URL}/auth/calendar/google/connect`;
}
