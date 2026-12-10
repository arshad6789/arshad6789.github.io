// Memory Hub — share links
// GET /functions/v1/share?t=<token>
// Returns the moments chosen for a share link, with photo/video links that expire in 2 hours.
// Only works while the link exists, isn't turned off and hasn't expired. Nothing else is readable.
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "GET") return json({ error: "method" }, 405);

  const token = (new URL(req.url).searchParams.get("t") || "").trim();
  if (!/^[A-Za-z0-9]{14,40}$/.test(token)) return json({ error: "not_found" }, 404);

  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, key, { auth: { persistSession: false } });

  const { data: share, error } = await sb.from("shares").select("*").eq("token", token).maybeSingle();
  if (error || !share || share.revoked || (share.expires_at && new Date(share.expires_at) < new Date())) {
    return json({ error: "not_found" }, 404);
  }

  const ids: string[] = (share.moment_ids || []).slice(0, 300);
  const { data: moments } = ids.length
    ? await sb.from("moments")
        .select("id,title,note,category,place,taken_on,width,height,media_type,image_path,video_path,duration,created_at")
        .eq("user_id", share.owner).in("id", ids)
    : { data: [] };

  const paths = (moments || []).flatMap((m) => [m.image_path, m.video_path].filter(Boolean));
  const urls: Record<string, string> = {};
  for (let i = 0; i < paths.length; i += 100) {
    const { data } = await sb.storage.from("moments").createSignedUrls(paths.slice(i, i + 100), 60 * 60 * 2);
    (data || []).forEach((d) => { if (d.signedUrl && d.path) urls[d.path] = d.signedUrl; });
  }

  let from = "";
  try {
    const { data: u } = await sb.auth.admin.getUserById(share.owner);
    from = String(u?.user?.user_metadata?.name || "").slice(0, 40);
  } catch (_) { /* name is optional */ }

  sb.from("shares").update({ views: (share.views || 0) + 1, last_viewed_at: new Date().toISOString() })
    .eq("id", share.id).then(() => {});

  return json({
    title: share.title, intro: share.intro, outro: share.outro, to: share.to_name, from,
    template: share.template, token,
    moments: (moments || []).map((m) => ({
      id: m.id, title: m.title, note: m.note, category: m.category, place: m.place,
      taken_on: m.taken_on, width: m.width, height: m.height, media_type: m.media_type,
      duration: m.duration, created_at: m.created_at,
      image_url: urls[m.image_path] || "", video_url: m.video_path ? urls[m.video_path] || "" : "",
    })),
  });
});
