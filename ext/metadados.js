// Procura no arquivo as marcas que os próprios geradores deixam. Cada nome é uma chave de motivo em ext/_locales.
const MARCAS = [
  // IPTC/C2PA. "compositeWithTrainedAlgorithmicMedia" (retoque com IA) fica de fora: o "T" maiúsculo não casa.
  [/trainedAlgorithmicMedia/, "assinatura"],
  [/Steps: \d+, (Sampler|Schedule|CFG)/, "sd"],
  [/"class_type"\s*:\s*"(KSampler|SamplerCustom|CLIPTextEncode)/, "comfy"],
  [/Made with Google AI/, "google"],
  [/NovelAI/, "novelai"],
  [/Job ID: [0-9a-f]{8}-[0-9a-f-]{27}/, "midjourney"]
];
const PONTA = 512 * 1024;

export function lerMetadados(buffer) {
  const b = new Uint8Array(buffer);
  const ler = (p) => new TextDecoder("latin1").decode(p);
  const texto = b.length <= PONTA * 2 ? ler(b) : ler(b.subarray(0, PONTA)) + "\n" + ler(b.subarray(-PONTA));
  // Dados do Stable Diffusion em JPEG vêm em UTF-16, com um zero entre as letras.
  const limpo = texto.replaceAll("\0", "");
  for (const [re, nome] of MARCAS) if (re.test(limpo)) return nome;
  return null;
}
