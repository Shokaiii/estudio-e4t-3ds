#!/bin/sh
# Compila o zopfli para WASM (sem libc). Fontes: https://github.com/google/zopfli (pasta src/zopfli).
clang --target=wasm32 -O2 -nostdlib -ffreestanding -Iinc -Isrc/src/zopfli -DNDEBUG \
  -Wl,--no-entry -Wl,--export=zop_buffer -Wl,--export=zop_liberar -Wl,--export=zop_comprimir -Wl,--export=zop_saida -Wl,--export=zop_bp \
  -Wl,--export=memory -Wl,--allow-undefined -Wl,-z,stack-size=1048576 \
  -o zopfli.wasm zopfli-e4t.c src/src/zopfli/blocksplitter.c src/src/zopfli/cache.c src/src/zopfli/deflate.c src/src/zopfli/hash.c \
  src/src/zopfli/katajainen.c src/src/zopfli/lz77.c src/src/zopfli/squeeze.c src/src/zopfli/tree.c src/src/zopfli/util.c
