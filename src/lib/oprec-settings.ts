import { oprecConfig } from "@/config/oprec.config";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";

export interface OprecRuntimeSettings {
  isOpen: boolean;
  deadlineIso: string;
  deadlineLabel: string;
  closedMessage: string;
  isEffectiveOpen: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
  source: "database" | "fallback";
}

interface OprecSettingsRow {
  is_open: boolean;
  deadline_iso: string;
  closed_message: string | null;
  updated_at: string | null;
  updated_by: string | null;
}

export function formatDeadlineWib(isoString: string): string {
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) {
    return oprecConfig.registrationDeadline;
  }

  const datePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(date);

  const timePart = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  })
    .format(date)
    .replace(".", ":");

  return `${datePart}, ${timePart} WIB`;
}

export function evaluateRegistrationOpen(
  isOpen: boolean,
  deadlineIso: string,
  now: Date = new Date()
): boolean {
  if (!isOpen) return false;
  const deadlineMs = Date.parse(deadlineIso);
  if (Number.isNaN(deadlineMs)) return isOpen;
  return now.getTime() <= deadlineMs;
}

export function buildDefaultOprecSettings(
  now: Date = new Date()
): OprecRuntimeSettings {
  const deadlineIso = oprecConfig.registrationDeadlineIso;
  const isOpen = oprecConfig.isOpen;
  return {
    isOpen,
    deadlineIso,
    deadlineLabel: formatDeadlineWib(deadlineIso),
    closedMessage: oprecConfig.closedMessage,
    isEffectiveOpen: evaluateRegistrationOpen(isOpen, deadlineIso, now),
    updatedAt: null,
    updatedBy: null,
    source: "fallback",
  };
}

export async function getOprecSettings(): Promise<OprecRuntimeSettings> {
  const fallback = buildDefaultOprecSettings();

  try {
    const supabase = createAdminSupabaseClient();
    const { data, error } = await supabase
      .from("oprec_settings")
      .select("is_open, deadline_iso, closed_message, updated_at, updated_by")
      .eq("id", 1)
      .maybeSingle<OprecSettingsRow>();

    if (error || !data) {
      return fallback;
    }

    const deadlineIso = data.deadline_iso || fallback.deadlineIso;
    const isOpen = Boolean(data.is_open);
    const closedMessage =
      data.closed_message && data.closed_message.trim().length > 0
        ? data.closed_message.trim()
        : fallback.closedMessage;

    return {
      isOpen,
      deadlineIso,
      deadlineLabel: formatDeadlineWib(deadlineIso),
      closedMessage,
      isEffectiveOpen: evaluateRegistrationOpen(isOpen, deadlineIso),
      updatedAt: data.updated_at ?? null,
      updatedBy: data.updated_by ?? null,
      source: "database",
    };
  } catch {
    return fallback;
  }
}
