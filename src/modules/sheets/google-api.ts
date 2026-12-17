import crypto from "node:crypto";

export interface ConfigGoogleSheets {
  email: string;
  privateKey: string;
  spreadsheetId: string;
}

export function obtenerConfigGoogleSheets(): ConfigGoogleSheets | null {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() ?? "";
  const rawKey = process.env.GOOGLE_PRIVATE_KEY?.trim() ?? "";
  const spreadsheetId = process.env.GOOGLE_SPREADSHEET_ID?.trim() ?? "";

  if (!email || !rawKey || !spreadsheetId) return null;
  return {
    email,
    privateKey: rawKey.replace(/\\n/g, "\n"),
    spreadsheetId,
  };
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function obtenerAccessToken(cfg: ConfigGoogleSheets): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64Url(
    JSON.stringify({
      iss: cfg.email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    })
  );

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${payload}`);
  const signature = base64Url(signer.sign(cfg.privateKey));
  const assertion = `${header}.${payload}.${signature}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Google OAuth error (${resp.status}): ${txt}`);
  }

  const json = (await resp.json()) as { access_token?: string };
  if (!json.access_token) {
    throw new Error("Google OAuth no devolvió access_token.");
  }
  return json.access_token;
}

export async function escribirHojaGoogleSheets(
  cfg: ConfigGoogleSheets,
  rango: string,
  valores: (string | number)[][]
): Promise<void> {
  const token = await obtenerAccessToken(cfg);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
    cfg.spreadsheetId
  )}/values/${encodeURIComponent(rango)}?valueInputOption=USER_ENTERED`;

  const resp = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      range: rango,
      majorDimension: "ROWS",
      values: valores,
    }),
  });

  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`Google Sheets API error (${resp.status}): ${txt}`);
  }
}
