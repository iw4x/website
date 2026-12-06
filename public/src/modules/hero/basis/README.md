# Basis Universal transcoder

The transcoder the hero worker turns the bundle's KTX2 textures into GPU
formats with (see ../scene.js). It is Binomial's
[Basis Universal](https://github.com/BinomialLLC/basis_universal)
transcoder, Apache-2.0 (see LICENSE), built from commit
3cfae2e50efe7543d4904e92ffc052b935fc7154 with Emscripten 7.0.3.

We can't use the copy three.js ships: it is built with glue code that
calls `new Function()`, which the page's CSP (`script-src` without
`'unsafe-eval'`) blocks. This one is built with `NO_DYNAMIC_EXECUTION`,
whose glue never does, and without the parts our bundles don't use
(Zstandard, which only UASTC files use, and PVRTC1):

```
cd basis_universal/webgl/transcoder
sed -i 's/\tBASISD_SUPPORT_PVRTC2=0/&\n\tBASISD_SUPPORT_PVRTC1=0/' CMakeLists.txt
emcmake cmake -S . -B build -DCMAKE_BUILD_TYPE=Release \
  -DNO_DYNAMIC_EXECUTION=TRUE -DKTX2_ZSTANDARD=FALSE \
  -DCMAKE_CXX_FLAGS='-include mutex'
cmake --build build
cp build/basis_transcoder.js build/basis_transcoder.wasm <here>
```

Note that the `-include mutex` makes up for an `#include <mutex>` missing
from basis_wrappers.cpp, which older libc++ pulled in indirectly. Turning
off more of the formats (UASTC HDR, XUASTC) would make it smaller, but at
that commit the transcoder no longer builds without them.
