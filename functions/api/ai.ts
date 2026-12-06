type Env = { GEMINI_API_KEY?: string; GEMINI_MODEL?: string };
class ApiError extends Error { constructor(message: string, public status = 400) { super(message); } }
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
let jwksCache: { keys: JsonWebKey[]; expires: number } | null = null;
function decodeBase64Url(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  const raw = atob(normalized); const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
function parsePart(value: string) { return JSON.parse(new TextDecoder().decode(decodeBase64Url(value))); }
async function googleKeys(): Promise<JsonWebKey[]> {
  if (jwksCache && jwksCache.expires > Date.now()) return jwksCache.keys;
  const response = await fetch("https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com");
  if (!response.ok) throw new ApiError("Tidak dapat mengesahkan akaun Firebase buat sementara waktu.", 503);
  const body = await response.json() as { keys?: JsonWebKey[] };
  if (!body.keys?.length) throw new ApiError("Kunci pengesahan Firebase tidak tersedia.", 503);
  jwksCache = { keys: body.keys, expires: Date.now() + 60 * 60 * 1000 };
  return body.keys;
}
async function verifyFirebaseToken(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new ApiError("Sila log masuk untuk menggunakan AI.", 401);
  const parts = token.split(".");
  if (parts.length !== 3) throw new ApiError("Token log masuk tidak sah.", 401);
  try {
    const header = parsePart(parts[0]); const claims = parsePart(parts[1]);
    const projectId = "rph-smart-praktikum";
    const now = Math.floor(Date.now() / 1000);
    if (header.alg !== "RS256" || !header.kid || claims.aud !== projectId || claims.iss !== `https://securetoken.google.com/${projectId}` || typeof claims.sub !== "string" || !claims.sub || typeof claims.exp !== "number" || claims.exp < now || typeof claims.iat !== "number" || claims.iat > now + 60) throw new Error("claim");
    const keyJwk = (await googleKeys()).find(key => (key as any).kid === header.kid);
    if (!keyJwk) throw new Error("key");
    const key = await crypto.subtle.importKey("jwk", keyJwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
    const signature = decodeBase64Url(parts[2]);
    const signatureBuffer = signature.buffer.slice(
      signature.byteOffset,
      signature.byteOffset + signature.byteLength
    ) as ArrayBuffer;
    const signedData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const valid = await crypto.subtle.verify(
      { name: "RSASSA-PKCS1-v1_5" },
      key,
      signatureBuffer,
      signedData
    );
    if (!valid) throw new Error("signature");
    return claims;
  } catch (error) {
    console.error("Firebase token verification failed", (error as Error)?.message);
    throw new ApiError("Sesi log masuk tidak sah. Sila log masuk semula.", 401);
  }
}
function makePrompt(task: string, data: unknown) {
  return `Anda ialah pembantu perancangan pengajaran untuk guru pelatih sekolah rendah di Malaysia. Jawab dalam Bahasa Melayu Malaysia yang jelas, praktikal dan profesional.\n\nTUGAS: ${task}\n\nMAKLUMAT GURU DAN DOKUMEN RUJUKAN:\n${JSON.stringify(data)}\n\nPanduan penting:\n- Hasilkan draf yang sesuai dengan mata pelajaran, tahun dan masa yang diberikan.\n- Jika dokumen RPT/DSKP/template disertakan, utamakan kandungan dokumen itu dan nyatakan nama fail rujukan.\n- Jangan reka kod Standard Kandungan (SK) atau Standard Pembelajaran (SP). Jika kod tidak diberi, tinggalkan sebagai ruang untuk guru isi atau minta guru semak DSKP rasmi.\n- Aktiviti mesti sesuai dengan umur murid sekolah rendah, boleh dilaksanakan dalam kelas dan menyatakan peranan guru serta murid.\n- Objektif mesti boleh diukur. Pastikan jumlah masa aktiviti munasabah dan selari dengan tempoh PdP.\n- PBD dan Tahap Penguasaan (TP) mesti ditentukan oleh guru berdasarkan evidens; jangan membuat keputusan TP automatik.\n- Berikan jawapan berformat tajuk dan senarai yang mudah disalin ke dalam RPH. Nyatakan andaian jika maklumat penting tidak diberikan.`;
}
export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
  try {
    await verifyFirebaseToken(request);
    if (!env.GEMINI_API_KEY) throw new ApiError("Gemini AI belum dikonfigurasi. Tambah GEMINI_API_KEY dalam Cloudflare Pages Settings → Variables and Secrets.", 503);
    const raw = await request.text();
    if (raw.length > 180_000) throw new ApiError("Maklumat rujukan terlalu panjang. Kurangkan teks dokumen.", 413);
    let body: any;
    try { body = JSON.parse(raw); } catch { throw new ApiError("Permintaan tidak sah.", 400); }
    const task = typeof body.task === "string" ? body.task.slice(0, 100) : "Bantu merancang pengajaran";
    const data = body.data ?? {};
    const model = env.GEMINI_MODEL || "gemini-2.5-flash-lite";
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: makePrompt(task, data) }] }], generationConfig: { temperature: 0.55, maxOutputTokens: 6000 } }),
      signal: AbortSignal.timeout(35_000),
    });
    const result: any = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status;
      if (status === 400) throw new ApiError("Gemini tidak menerima maklumat ini. Semak input dan cuba lagi.", 502);
      if (status === 401 || status === 403) throw new ApiError("API key Gemini tidak sah atau tiada kebenaran.", 502);
      if (status === 429) throw new ApiError("Kuota Gemini telah dicapai. Cuba lagi kemudian atau semak had penggunaan.", 502);
      throw new ApiError(`Perkhidmatan Gemini mengalami ralat (${status}). Cuba lagi kemudian.`, 502);
    }
    const text = (result?.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || "").join("").trim();
    if (!text) throw new ApiError("Gemini tidak menghasilkan jawapan. Cuba sekali lagi.", 502);
    return json({ text });
  } catch (error) {
    if (error instanceof ApiError) return json({ error: error.message }, error.status);
    console.error("AI endpoint failed", (error as Error)?.message);
    return json({ error: "Ralat pelayan ketika menjana kandungan AI." }, 500);
  }
};
