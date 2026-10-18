// Names a plant from a hiker's photo with Pl@ntNet. The app sends a shrunk, re-encoded
// JPEG (no EXIF) as base64. This claims one of the hiker's daily identifications,
// forwards the photo, and returns the best matches. Photos are never stored or logged
// here: the app saves the photo itself when the hiker keeps the find.
//
// The Pl@ntNet key lives in the PLANTNET_API_KEY secret, never in the app.

import { createClient } from "@supabase/supabase-js";

const PLANTNET = "https://my-api.plantnet.org/v2/identify/all";
const ORGANS = new Set(["flower", "leaf", "auto"]); // PLANT_ORGANS in packages/schemas
const MAX_BASE64 = 7_000_000; // about 5 MB of JPEG, the plant-photos bucket limit
const RESULTS = 4; // the best match and up to three others

const url = Deno.env.get("SUPABASE_URL")!;
const plantnetKey = Deno.env.get("PLANTNET_API_KEY");

// The Expo web build calls this from the browser.
const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type PlantNetResponse = {
  results: {
    score: number;
    species: {
      scientificNameWithoutAuthor: string;
      commonNames?: string[];
      family?: { scientificNameWithoutAuthor?: string };
    };
  }[];
  remainingIdentificationRequests?: number;
};

function reply(body: unknown, status = 200) {
  return Response.json(body, { status, headers: cors });
}

function failure(step: string, detail: string | number | undefined) {
  console.error(JSON.stringify({ step, detail: detail ?? "unknown" }));
  return reply({ error: `${step}_failed` }, 502);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: cors });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: cors });
  if (!plantnetKey) return reply({ error: "not_configured" }, 503);

  // The gateway doesn't check the JWT (verify_jwt = false in config.toml). Claiming an
  // identification as the caller does: anon can't run claim_plant_identification().
  const authorization = req.headers.get("Authorization");
  const apikey = req.headers.get("apikey");
  if (!authorization || !apikey) return reply({ error: "not_signed_in" }, 401);

  let image: string;
  let organ: string;
  try {
    ({ image, organ } = await req.json());
  } catch {
    return reply({ error: "invalid_request" }, 400);
  }
  if (typeof image !== "string" || image.length === 0 || image.length > MAX_BASE64 || !ORGANS.has(organ)) {
    return reply({ error: "invalid_request" }, 400);
  }

  const supabase = createClient(url, apikey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  });
  const { data: allowed, error } = await supabase.rpc("claim_plant_identification");
  if (error) {
    return error.code === "42501" || error.code === "PGRST301"
      ? reply({ error: "not_signed_in" }, 401)
      : failure("claim", error.code);
  }
  if (!allowed) return reply({ error: "daily_limit" }, 429);

  let bytes: Uint8Array;
  try {
    bytes = Uint8Array.from(atob(image), (c) => c.charCodeAt(0));
  } catch {
    return reply({ error: "invalid_request" }, 400);
  }

  const form = new FormData();
  form.append("images", new Blob([bytes], { type: "image/jpeg" }), "plant.jpg");
  form.append("organs", organ);
  const params = new URLSearchParams({
    "api-key": plantnetKey,
    lang: "en",
    "nb-results": String(RESULTS),
    "include-related-images": "false",
  });

  let res: Response;
  try {
    res = await fetch(`${PLANTNET}?${params}`, { method: "POST", body: form });
  } catch {
    return failure("plantnet", "network");
  }
  // Pl@ntNet answers 404 when nothing in the photo looks like a known species.
  if (res.status === 404) return reply({ matches: [] });
  if (!res.ok) return failure("plantnet", res.status);

  const body = (await res.json()) as PlantNetResponse;
  const matches = body.results.slice(0, RESULTS).map((r) => ({
    scientificName: r.species.scientificNameWithoutAuthor,
    commonName: r.species.commonNames?.[0] ?? null,
    family: r.species.family?.scientificNameWithoutAuthor ?? null,
    score: Math.round(r.score * 1000) / 1000,
  }));

  console.log(JSON.stringify({ matches: matches.length, remaining: body.remainingIdentificationRequests }));
  return reply({ matches });
});
