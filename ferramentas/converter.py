"""Refaz ext/modelo a partir das redes originais (ver ext/CREDITOS.txt).

O MatMulNBits das originais é lento no WebAssembly: 17 a 28 s por imagem num i5-4210U, contra uns 2,5 s em int8 dinâmico.
uso: python ferramentas/converter.py original.onnx saida.onnx     (pip install onnx onnxruntime numpy)
"""
import os
import sys
import tempfile

import numpy as np
import onnx
from onnx import helper as oh, numpy_helper as nh
from onnxruntime.quantization import QuantType, quantize_dynamic

src, q8 = sys.argv[1:3]
tmp = tempfile.mkdtemp()
corte, f32 = os.path.join(tmp, "corte.onnx"), os.path.join(tmp, "f32.onnx")
onnx.utils.extract_model(src, corte, ["pixel_values"], ["logits"], check_model=False)   # tira o ramo de vídeo
m=onnx.load(corte); g=m.graph; I={t.name:t for t in g.initializer}
drop=set(); new=[]
for n in g.node:
    if n.op_type!='MatMulNBits': new.append(n); continue
    a={x.name:oh.get_attribute_value(x) for x in n.attribute}; K,N,bits,bs=a['K'],a['N'],a.get('bits',4),a['block_size']
    B=nh.to_array(I[n.input[1]]); nb=(K+bs-1)//bs; B=B.reshape(N,nb,-1)
    sc=nh.to_array(I[n.input[2]]).reshape(N,nb,1).astype(np.float32)
    zp=nh.to_array(I[n.input[3]]).reshape(N,-1) if len(n.input)>3 and n.input[3] else None
    if bits==4:
        B=np.stack([B&15,B>>4],-1).reshape(N,nb,-1)
        if zp is not None: zp=np.stack([zp&15,zp>>4],-1).reshape(N,-1)
    z=(zp[:,:nb,None] if zp is not None else np.full((N,nb,1),1<<(bits-1))).astype(np.float32)
    W=((B[:,:,:bs].astype(np.float32)-z)*sc).reshape(N,-1)[:,:K].T.copy()
    nm=n.input[1]+'_f'; g.initializer.append(nh.from_array(W,nm)); drop|=set(n.input[1:4])
    if len(n.input)>5 and n.input[5]:
        new+= [oh.make_node('MatMul',[n.input[0],nm],[n.output[0]+'_mm'],n.name+'_mm'),oh.make_node('Add',[n.output[0]+'_mm',n.input[5]],[n.output[0]],n.name+'_add')]
    else: new.append(oh.make_node('MatMul',[n.input[0],nm],[n.output[0]],n.name+'_mm'))
del g.node[:]; g.node.extend(new)
keep=[t for t in g.initializer if t.name not in drop]; del g.initializer[:]; g.initializer.extend(keep)
onnx.save(m, f32)
quantize_dynamic(f32,q8,weight_type=QuantType.QInt8,per_channel=True,op_types_to_quantize=['MatMul','Gemm'])
