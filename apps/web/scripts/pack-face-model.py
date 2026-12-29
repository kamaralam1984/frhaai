# How public/models/face_recognition_sface.onnx was made from OpenCV Zoo's face_recognition_sface_2021dec.onnx (Apache 2.0):
# weights stored as 16-bit numbers (half the download) and initialisers removed from the inputs (lets the runtime optimise).
# Usage: python pack-face-model.py in.onnx out.onnx   (needs: pip install onnx)
import onnx,sys,numpy as np
from onnx import numpy_helper as nh, helper as h, TensorProto as T
m=onnx.load(sys.argv[1]); g=m.graph; names={i.name for i in g.initializer}
keep=[i for i in g.input if i.name not in names]; del g.input[:]; g.input.extend(keep); m.ir_version=max(m.ir_version,4)
inits=list(g.initializer); del g.initializer[:]; casts=[]; worst=0
for t in inits:
    a=nh.to_array(t)
    if a.dtype==np.float32 and a.size>64 and np.abs(a).max()<60000:
        b=a.astype(np.float16); r=float(np.abs(b-a).max()/(np.abs(a).max() or 1))
        if r>1e-3: g.initializer.append(t); continue
        worst=max(worst,r)
        g.initializer.append(nh.from_array(b,t.name+"_h")); casts.append(h.make_node("Cast",[t.name+"_h"],[t.name],to=T.FLOAT))
    else: g.initializer.append(t)
nodes=list(g.node); del g.node[:]; g.node.extend(casts+nodes)
onnx.checker.check_model(m); onnx.save(m,sys.argv[2]); print("rounding",worst,[i.name for i in g.input],[o.name for o in g.output],m.opset_import[0].version)
