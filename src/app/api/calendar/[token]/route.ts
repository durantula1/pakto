import { calendarFeed } from "@/modules/calendar/ics";

export const runtime = "nodejs";

/**
 * The private .ics subscription (Settings in the calendar page). Calendar apps poll it without a
 * session, so the token in the address is the only key; a revoked or unknown one gets 404.
 */
export async function GET(
  _request: Request,
  { params }: RouteContext<"/api/calendar/[token]">,
) {
  const { token } = await params;
  const body =
    token.length >= 20 && token.length <= 100
      ? await calendarFeed(token.replace(/\.ics$/, ""))
      : null;
  if (!body)
    return new Response("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store" },
    });
  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="pakto.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
