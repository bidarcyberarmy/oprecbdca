import { NextResponse } from "next/server";
import { getOprecSettings } from "@/lib/oprec-settings";

export const dynamic = "force-dynamic";

export async function GET() {
  const settings = await getOprecSettings();

  return NextResponse.json(
    {
      isOpen: settings.isOpen,
      isEffectiveOpen: settings.isEffectiveOpen,
      deadlineIso: settings.deadlineIso,
      deadlineLabel: settings.deadlineLabel,
      closedMessage: settings.closedMessage,
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store, max-age=0",
      },
    }
  );
}
