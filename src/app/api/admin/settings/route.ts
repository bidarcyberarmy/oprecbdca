import { NextResponse } from "next/server";
import { z } from "zod";
import {
  evaluateRegistrationOpen,
  formatDeadlineWib,
} from "@/lib/oprec-settings";
import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { createServerSupabaseClient } from "@/lib/supabase/server";

const updateSettingsSchema = z.object({
  isOpen: z.boolean(),
  deadlineIso: z
    .string()
    .trim()
    .refine((value) => !Number.isNaN(Date.parse(value)), {
      message: "Format tanggal dan jam batas pendaftaran tidak valid.",
    }),
  closedMessage: z
    .string()
    .trim()
    .min(10, "Pesan penutupan minimal 10 karakter.")
    .max(500, "Pesan penutupan maksimal 500 karakter."),
});

function jsonResponse(body: Record<string, unknown>, status: number) {
  return NextResponse.json(body, {
    status,
    headers: {
      "Cache-Control": "no-store, max-age=0",
    },
  });
}

export async function PATCH(request: Request) {
  const serverSupabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await serverSupabase.auth.getUser();

  if (!user) {
    return jsonResponse(
      { error: "Akses ditolak. Silakan login terlebih dahulu." },
      401
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "Format data tidak valid." }, 400);
  }

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    const firstMessage =
      Object.values(parsed.error.flatten().fieldErrors).flat()[0] ??
      "Mohon periksa kembali pengaturan pendaftaran.";
    return jsonResponse({ error: firstMessage }, 400);
  }

  const { isOpen, deadlineIso, closedMessage } = parsed.data;
  const normalizedIso = new Date(deadlineIso).toISOString();
  const nowIso = new Date().toISOString();

  try {
    const adminSupabase = createAdminSupabaseClient();
    const { data, error } = await adminSupabase
      .from("oprec_settings")
      .upsert(
        {
          id: 1,
          is_open: isOpen,
          deadline_iso: normalizedIso,
          closed_message: closedMessage,
          updated_at: nowIso,
          updated_by: user.email ?? "admin",
        },
        { onConflict: "id" }
      )
      .select("is_open, deadline_iso, closed_message, updated_at, updated_by")
      .single();

    if (error) {
      console.error("Failed updating oprec_settings:", error.message);
      if (
        error.code === "42P01" ||
        error.code === "PGRST205" ||
        error.message.includes("oprec_settings")
      ) {
        return jsonResponse(
          {
            error:
              "Tabel oprec_settings belum dibuat di Supabase. Jalankan file supabase/oprec_settings.sql di Supabase SQL Editor terlebih dahulu.",
          },
          503
        );
      }

      return jsonResponse(
        { error: "Gagal menyimpan pengaturan pendaftaran." },
        500
      );
    }

    return jsonResponse(
      {
        message: "Pengaturan pendaftaran berhasil diperbarui.",
        data: {
          isOpen: Boolean(data.is_open),
          deadlineIso: data.deadline_iso,
          deadlineLabel: formatDeadlineWib(data.deadline_iso),
          closedMessage: data.closed_message,
          isEffectiveOpen: evaluateRegistrationOpen(
            Boolean(data.is_open),
            data.deadline_iso
          ),
          updatedAt: data.updated_at,
          updatedBy: data.updated_by,
          source: "database",
        },
      },
      200
    );
  } catch (error) {
    console.error("Unexpected error in PATCH /api/admin/settings:", error);
    return jsonResponse(
      { error: "Terjadi gangguan server saat menyimpan pengaturan." },
      500
    );
  }
}
