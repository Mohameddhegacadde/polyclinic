export const formatNumber = (value: number | null | undefined) => new Intl.NumberFormat().format(value ?? 0);

export const formatMoney = (value: number | null | undefined, currency = "USD") =>
    new Intl.NumberFormat(undefined, { style: "currency", currency }).format(value ?? 0);

export const formatDateTime = (value: string | null | undefined) =>
    value
        ? new Date(value).toLocaleString(undefined, {
              day: "2-digit",
              month: "short",
              year: "numeric",
              hour: "2-digit",
              minute: "2-digit",
          })
        : "—";

export const timeAgo = (value: string) => {
    const seconds = Math.round((Date.now() - new Date(value).getTime()) / 1000);
    if (seconds < 60) return "just now";
    const minutes = Math.round(seconds / 60);
    if (minutes < 60) return `${minutes} min ago`;
    const hours = Math.round(minutes / 60);
    if (hours < 24) return `${hours} h ago`;
    return formatDateTime(value);
};

export const titleCase = (value: string | null | undefined) =>
    (value ?? "").replace(/[_-]+/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD in the browser's local time (what <input type="date"> uses). */
export const localDate = (d: Date = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "YYYY-MM-DD HH:mm" local wall-clock time, the format the API expects for appointments. */
export const localDateTime = (d: Date) => `${localDate(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;

export const addDays = (date: string, days: number) => {
    const d = new Date(`${date}T00:00:00`);
    d.setDate(d.getDate() + days);
    return localDate(d);
};

export const formatDate = (value: string | null | undefined) =>
    value ? new Date(value.length === 10 ? `${value}T00:00:00` : value).toLocaleDateString(undefined, { day: "2-digit", month: "short", year: "numeric" }) : "—";

export const formatTime = (value: string | null | undefined) =>
    value ? new Date(value).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" }) : "—";

export const formatLongDate = (date: string) =>
    new Date(`${date}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

/** Minutes elapsed since an ISO timestamp, as "5 min" / "1 h 20 min". */
export const waitingFor = (value: string, now = Date.now()) => {
    const minutes = Math.max(0, Math.floor((now - new Date(value).getTime()) / 60000));
    if (minutes < 60) return `${minutes} min`;
    const h = Math.floor(minutes / 60);
    return `${h} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
};

export const sexLabel = (sex: string | null | undefined) => ({ male: "Male", female: "Female", other: "Other", unknown: "Unknown" } as Record<string, string>)[sex ?? ""] ?? "—";
