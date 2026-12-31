"""Prepara as três redes dos filtros de nudez, roupa íntima e violência em ext/modelo.
uso: python ferramentas/corpo.py <pasta com nano.onnx, small.onnx, sig_v.onnx, sig_t.onnx e tokenizer.json>
Precisa de onnx, onnxruntime, numpy e "tokenizers<1". Os endereços dos originais estão em ext/CREDITOS.txt.
"""
import json, shutil, sys
from pathlib import Path
import numpy as np, onnx, onnxruntime as ort
from onnx import helper as h, numpy_helper as nh, TensorProto as T
from onnxruntime.quantization import QuantType, quantize_dynamic
from tokenizers import Tokenizer

M, EXT = Path(sys.argv[1]), Path(__file__).parent.parent / "ext/modelo"
FRASES = json.loads((Path(__file__).parent / "frases.json").read_text("utf8"))  # a ordem dos grupos é a da saída

def int8(de, para):
    if Path(para).exists(): return
    quantize_dynamic(de, para, weight_type=QuantType.QUInt8, op_types_to_quantize=["MatMul", "Gemm"], extra_options={"MatMulConstBOnly": True})

shutil.copy(M / "nano.onnx", EXT / "triagem.onnx")
int8(M / "small.onnx", EXT / "corpo.onnx")

# Rede de roupa: SigLIP 2 comparando a imagem com frases prontas. As frases viram pesos, e o texto não precisa ir junto.
tok = Tokenizer.from_file(str(M / "tokenizer.json")); st = ort.InferenceSession(str(M / "sig_t.onnx"))
def vetores(frases):
    ids = [(tok.encode(f.lower()).ids[:64] + [0] * 64)[:64] for f in frases]
    v = st.run(["pooler_output"], {st.get_inputs()[0].name: np.array(ids, np.int64)})[0]
    return v / np.linalg.norm(v, axis=1, keepdims=True)
int8(M / "sig_v.onnx", M / "sig_v8.onnx")
m = onnx.load(M / "sig_v8.onnx"); g = m.graph
g.initializer.append(nh.from_array(np.concatenate([vetores(f) for f in FRASES.values()]).T.astype(np.float32) * 100, "frases"))
g.initializer.append(nh.from_array(np.array([len(f) for f in FRASES.values()], np.int64), "tamanhos"))
partes = [f"g_{k}" for k in FRASES]
g.node.extend([h.make_node("LpNormalization", ["pooler_output"], ["unitario"], axis=-1, p=2),
               h.make_node("MatMul", ["unitario", "frases"], ["parecidos"]),
               h.make_node("Split", ["parecidos", "tamanhos"], partes, axis=1)])
opset = next(o.version for o in m.opset_import if o.domain in ("", "ai.onnx"))
for p in partes:
    if opset >= 18:
        if p == partes[0]: g.initializer.append(nh.from_array(np.array([1], np.int64), "eixo"))
        g.node.append(h.make_node("ReduceMax", [p, "eixo"], ["max_" + p], keepdims=1))
    else: g.node.append(h.make_node("ReduceMax", [p], ["max_" + p], axes=[1], keepdims=1))
g.node.append(h.make_node("Concat", ["max_" + p for p in partes], ["grupos"], axis=1))
del g.output[:]; g.output.append(h.make_tensor_value_info("grupos", T.FLOAT, [None, len(partes)]))
onnx.checker.check_model(m); onnx.save(m, EXT / "roupa.onnx")
print(list(FRASES), [(p.name, p.stat().st_size) for p in EXT.iterdir()])
