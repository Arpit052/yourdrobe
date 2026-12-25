/** Shown next to every try-on. Clothsy asks for this, and it's fair to the person looking at it. */
export const AI_CAPTION = "AI-generated try-on. The real fit may differ.";

const XMP = `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:Iptc4xmpExt="http://iptc.org/std/Iptc4xmpExt/2008-02-29/" xmlns:dc="http://purl.org/dc/elements/1.1/" Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/compositeWithTrainedAlgorithmicMedia"><dc:description><rdf:Alt><rdf:li xml:lang="x-default">AI-generated virtual try-on, made with Clothsy AI. Fit, colour and drape may differ from the real garment.</rdf:li></rdf:Alt></dc:description></rdf:Description></rdf:RDF></x:xmpmeta>`;

/**
 * Write the standard "made with AI" marker (IPTC, in XMP) into a JPEG data URL.
 * Re-encoding an image drops the marker Clothsy put there, so the app adds it back to every copy it keeps.
 */
export function labelAsAi(dataUrl: string): string {
  const head = "data:image/jpeg;base64,";
  if (!dataUrl.startsWith(head)) return dataUrl;
  // The marker goes right after the first two bytes, so only the start of the file has to be decoded:
  // the first 4 base64 characters are 3 bytes (FF D8 FF).
  const first = atob(dataUrl.slice(head.length, head.length + 4));
  if (first.charCodeAt(0) !== 0xff || first.charCodeAt(1) !== 0xd8) return dataUrl;
  const body = "http://ns.adobe.com/xap/1.0/\0" + XMP;
  // Pad so that everything before the third original byte is a multiple of 3 bytes long, and base64 can simply be joined.
  let pad = 0;
  while ((2 + 4 + body.length + pad + 1) % 3) pad++;
  const len = body.length + pad + 2;
  const segment = String.fromCharCode(0xff, 0xe1, len >> 8, len & 255) + body + " ".repeat(pad);
  return head + btoa(first.slice(0, 2) + segment + first[2]) + dataUrl.slice(head.length + 4);
}
