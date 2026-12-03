"use client";

import { useEffect, useState } from "react";
import { isRegistrationOpen, oprecConfig } from "@/config/oprec.config";

const MAX_TIMEOUT_MS = 2_147_483_647; // setTimeout 32-bit signed int max (~24.8 days)

export interface ClientOprecStatus {
  isOpen: boolean;
  deadlineIso: string;
  deadlineLabel: string;
  closedMessage: string;
  isLoaded: boolean;
}

interface ApiOprecStatus {
  isOpen: boolean;
  isEffectiveOpen: boolean;
  deadlineIso: string;
  deadlineLabel: string;
  closedMessage: string;
}

const DEFAULT_STATUS: ClientOprecStatus = {
  isOpen: isRegistrationOpen(),
  deadlineIso: oprecConfig.registrationDeadlineIso,
  deadlineLabel: oprecConfig.registrationDeadline,
  closedMessage: oprecConfig.closedMessage,
  isLoaded: false,
};

let sharedFetchPromise: Promise<ApiOprecStatus | null> | null = null;
let sharedLastFetchedAt = 0;
const CACHE_TTL_MS = 15_000;

function fetchLiveOprecStatus(): Promise<ApiOprecStatus | null> {
  const now = Date.now();
  if (sharedFetchPromise && now - sharedLastFetchedAt < CACHE_TTL_MS) {
    return sharedFetchPromise;
  }

  sharedLastFetchedAt = now;
  sharedFetchPromise = fetch("/api/oprec-status", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return null;
      return (await res.json()) as ApiOprecStatus;
    })
    .catch(() => null);

  return sharedFetchPromise;
}

export function useOprecStatus(): ClientOprecStatus {
  const [status, setStatus] = useState<ClientOprecStatus>(() => ({
    isOpen: oprecConfig.isOpen,
    deadlineIso: oprecConfig.registrationDeadlineIso,
    deadlineLabel: oprecConfig.registrationDeadline,
    closedMessage: oprecConfig.closedMessage,
    isLoaded: false,
  }));

  useEffect(() => {
    let active = true;
    let timerId: number | undefined;

    function scheduleAutoClose(deadlineIso: string, masterOpen: boolean) {
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
        timerId = undefined;
      }
      if (!masterOpen) return;

      const deadlineMs = Date.parse(deadlineIso);
      if (Number.isNaN(deadlineMs)) return;

      const remainingMs = deadlineMs - Date.now() + 1000;
      if (remainingMs <= 0) {
        setStatus((prev) => ({ ...prev, isOpen: false }));
        return;
      }

      if (remainingMs <= MAX_TIMEOUT_MS) {
        timerId = window.setTimeout(() => {
          setStatus((prev) => ({ ...prev, isOpen: false }));
        }, remainingMs);
      }
    }

    // Immediate client-side clock evaluation before API resolves
    const localOpen = DEFAULT_STATUS.isOpen;
    setStatus((prev) => ({ ...prev, isOpen: localOpen }));

    fetchLiveOprecStatus().then((live) => {
      if (!active) return;

      if (!live) {
        setStatus((prev) => ({ ...prev, isOpen: localOpen, isLoaded: true }));
        scheduleAutoClose(oprecConfig.registrationDeadlineIso, oprecConfig.isOpen);
        return;
      }

      const deadlineMs = Date.parse(live.deadlineIso);
      const effectiveOpen =
        live.isOpen &&
        live.isEffectiveOpen &&
        (Number.isNaN(deadlineMs) ? true : Date.now() <= deadlineMs);

      setStatus({
        isOpen: effectiveOpen,
        deadlineIso: live.deadlineIso,
        deadlineLabel: live.deadlineLabel,
        closedMessage: live.closedMessage,
        isLoaded: true,
      });

      scheduleAutoClose(live.deadlineIso, live.isOpen);
    });

    return () => {
      active = false;
      if (timerId !== undefined) {
        window.clearTimeout(timerId);
      }
    };
  }, []);

  return status;
}

export function useRegistrationOpen(): boolean {
  return useOprecStatus().isOpen;
}
