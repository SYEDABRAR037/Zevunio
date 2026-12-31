import "server-only";

type CertificatePdfData = {
  certificate_number: string;
  recipient: string;
  type: string;
  issued_at: string;
  programme: string;
  cohort: string;
  programme_start: string;
  programme_end: string;
  description: string;
  issuer: string;
  tagline: string;
};

function safePdfText(value: string) {
  const normalized = value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
  const ascii = normalized.replace(/[^\x20-\x7e]/g, "");
  return ascii || "Recipient display name is stored in the private Zevunio certificate record.";
}

function escapePdf(value: string) {
  return safePdfText(value).replaceAll("\\", "\\\\").replaceAll("(", "\\(").replaceAll(")", "\\)");
}

export function buildAmbassadorCertificatePdf(data: CertificatePdfData) {
  const label = data.type.replaceAll("_", " ").toUpperCase();
  const issueDate = new Date(data.issued_at).toLocaleDateString("en-GB", { day: "2-digit", month: "long", year: "numeric", timeZone: "Asia/Kolkata" });
  const startDate = new Date(data.programme_start).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const endDate = new Date(data.programme_end).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
  const description = safePdfText(data.description).slice(0, 100);
  const content = [
    "q 0.067 0.075 0.133 rg 0 0 595 842 re f Q",
    "q 0.443 0.396 0.910 RG 28 w 30 30 535 782 re S Q",
    "q 0.98 0.98 0.99 rg 48 48 499 746 re f Q",
    "q 0.443 0.396 0.910 RG 2 w 59 59 477 724 re S Q",
    `BT /F2 18 Tf 0.443 0.396 0.910 rg 92 730 Td (${escapePdf(data.issuer.toUpperCase())}) Tj ET`,
    `BT /F1 11 Tf 0.067 0.075 0.133 rg 92 706 Td (${escapePdf(data.tagline)}) Tj ET`,
    `BT /F2 27 Tf 0.067 0.075 0.133 rg 92 620 Td (CERTIFICATE OF ${escapePdf(label)}) Tj ET`,
    "BT /F1 13 Tf 0.220 0.235 0.320 rg 92 555 Td (Presented to) Tj ET",
    `BT /F2 24 Tf 0.067 0.075 0.133 rg 92 516 Td (${escapePdf(data.recipient)}) Tj ET`,
    `BT /F1 10 Tf 0.220 0.235 0.320 rg 92 468 Td (${escapePdf(description)}) Tj ET`,
    `BT /F1 11 Tf 0.220 0.235 0.320 rg 92 442 Td (${escapePdf(data.programme)} - ${escapePdf(data.cohort)}) Tj ET`,
    `BT /F1 11 Tf 0.220 0.235 0.320 rg 92 418 Td (Programme period ${escapePdf(startDate)} to ${escapePdf(endDate)}) Tj ET`,
    `BT /F1 10 Tf 0.220 0.235 0.320 rg 92 378 Td (Issued ${escapePdf(issueDate)} - Certificate ${escapePdf(data.certificate_number)}) Tj ET`,
    "q 0.443 0.396 0.910 RG 1 w 92 320 m 503 320 l S Q",
    "BT /F2 12 Tf 0.067 0.075 0.133 rg 92 288 Td (Issued by Zevunio) Tj ET",
    "BT /F1 9 Tf 0.300 0.310 0.380 rg 92 260 Td (This is an honorary programme recognition record. It is not an academic) Tj ET",
    "BT /F1 9 Tf 0.300 0.310 0.380 rg 92 244 Td (credential, proof of identity, college endorsement, or employment guarantee.) Tj ET",
    `BT /F1 9 Tf 0.300 0.310 0.380 rg 92 100 Td (Policy record ${escapePdf(data.certificate_number)} - Zevunio - Discover beyond your campus.) Tj ET`,
  ].join("\n");

  const stream = Buffer.from(content, "ascii");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>",
    `<< /Length ${stream.length} >>\nstream\n${stream.toString("ascii")}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n% Zevunio certificate\n";
  const offsets = [0];
  for (let index = 0; index < objects.length; index += 1) {
    offsets.push(Buffer.byteLength(pdf, "ascii"));
    pdf += `${index + 1} 0 obj\n${objects[index]}\nendobj\n`;
  }
  const xrefOffset = Buffer.byteLength(pdf, "ascii");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, "ascii");
}
