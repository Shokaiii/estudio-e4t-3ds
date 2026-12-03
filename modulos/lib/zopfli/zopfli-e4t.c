/* Zopfli (Google, Apache-2.0) para o Estúdio E4T 3DS: deflate cru SEM o bloco final, para o plugin completar
   o tamanho exato do zlib. Inclui um alocador simples (classes de potência de 2) e as funções da libc que o
   zopfli usa (memcpy, qsort, log...). Compilado com: clang --target=wasm32 -O2 -nostdlib (ver compilar.sh). */
#include <stddef.h>
#include <stdint.h>
#include "zopfli.h"
#include "deflate.h"

/* ---------- memória ---------- */
extern unsigned char __heap_base;
static uintptr_t topo = 0, limite = 0;
static void* livres[40];
static void* bruto(size_t n) {
  if (!topo) { topo = ((uintptr_t)&__heap_base + 15) & ~(uintptr_t)15; limite = __builtin_wasm_memory_size(0) * 65536; }
  if (topo + n > limite) {
    size_t paginas = (topo + n - limite + 65535) / 65536;
    if (__builtin_wasm_memory_grow(0, paginas) == (size_t)-1) return 0;
    limite += paginas * 65536;
  }
  void* p = (void*)topo; topo += n; return p;
}
static int classe(size_t n) { int c = 4; while (((size_t)1 << c) < n + 16) c++; return c; }
void* malloc(size_t n) {
  int c = classe(n);
  void* b = livres[c];
  if (b) livres[c] = *(void**)b; else { b = bruto((size_t)1 << c); if (!b) return 0; }
  *(size_t*)b = (size_t)c;
  return (char*)b + 16;
}
void free(void* p) { if (!p) return; void* b = (char*)p - 16; int c = (int)*(size_t*)b; *(void**)b = livres[c]; livres[c] = b; }
void* memcpy(void* d, const void* s, size_t n) { unsigned char* a = d; const unsigned char* b = s; while (n--) *a++ = *b++; return d; }
void* memmove(void* d, const void* s, size_t n) { unsigned char* a = d; const unsigned char* b = s; if (a < b) while (n--) *a++ = *b++; else { a += n; b += n; while (n--) *--a = *--b; } return d; }
void* memset(void* d, int c, size_t n) { unsigned char* a = d; while (n--) *a++ = (unsigned char)c; return d; }
int memcmp(const void* x, const void* y, size_t n) { const unsigned char* a = x; const unsigned char* b = y; for (; n; n--, a++, b++) if (*a != *b) return *a - *b; return 0; }
size_t strlen(const char* s) { size_t n = 0; while (s[n]) n++; return n; }
void* calloc(size_t a, size_t b) { void* p = malloc(a * b); if (p) memset(p, 0, a * b); return p; }
void* realloc(void* p, size_t n) {
  if (!p) return malloc(n);
  int c = (int)*(size_t*)((char*)p - 16);
  if (n + 16 <= ((size_t)1 << c)) return p;
  void* q = malloc(n); if (!q) return 0;
  memcpy(q, p, ((size_t)1 << c) - 16); free(p); return q;
}
void exit(int c) { (void)c; __builtin_trap(); }
/* qsort: ordenação por inserção em blocos + mesclagem simples (o zopfli só ordena listas pequenas) */
static void troca(unsigned char* a, unsigned char* b, size_t s) { while (s--) { unsigned char t = *a; *a++ = *b; *b++ = t; } }
void qsort(void* base, size_t n, size_t s, int (*cmp)(const void*, const void*)) {
  unsigned char* v = base;
  /* heapsort (sem memória extra) */
  if (n < 2) return;
  for (size_t i = n / 2; i-- > 0;) { size_t r = i; for (;;) { size_t f = 2 * r + 1; if (f >= n) break; if (f + 1 < n && cmp(v + f * s, v + (f + 1) * s) < 0) f++; if (cmp(v + r * s, v + f * s) >= 0) break; troca(v + r * s, v + f * s, s); r = f; } }
  for (size_t m = n - 1; m > 0; m--) { troca(v, v + m * s, s); size_t r = 0; for (;;) { size_t f = 2 * r + 1; if (f >= m) break; if (f + 1 < m && cmp(v + f * s, v + (f + 1) * s) < 0) f++; if (cmp(v + r * s, v + f * s) >= 0) break; troca(v + r * s, v + f * s, s); r = f; } }
}
/* log natural: só orienta as escolhas do zopfli (não muda a correção da saída) */
double log(double x) {
  if (x <= 0) return -1e300;
  union { double d; uint64_t u; } u = { x };
  int e = (int)((u.u >> 52) & 0x7FF) - 1023;
  u.u = (u.u & 0x000FFFFFFFFFFFFFULL) | 0x3FF0000000000000ULL;     /* mantissa em [1,2) */
  double m = u.d, t = (m - 1) / (m + 1), t2 = t * t, s = 0, p = t;
  for (int k = 1; k < 30; k += 2) { s += p / k; p *= t2; }
  return 2 * s + e * 0.69314718055994530942;
}

/* ---------- entrada para o plugin ---------- */
static unsigned char* saida = 0; static size_t tamSaida = 0; static unsigned char bp = 0;
unsigned char* zop_buffer(size_t n) { return malloc(n); }
void zop_liberar(void* p) { free(p); }
/* comprime sem marcar o último bloco como final; -> tamanho em bytes (zop_bp: bits usados no último byte, 0 = cheio) */
size_t zop_comprimir(const unsigned char* in, size_t n, int iteracoes) {
  ZopfliOptions o; ZopfliInitOptions(&o); o.numiterations = iteracoes;
  if (saida) { free(saida); saida = 0; }
  tamSaida = 0; bp = 0;
  ZopfliDeflate(&o, 2, 0, in, n, &bp, &saida, &tamSaida);
  return tamSaida;
}
unsigned char* zop_saida(void) { return saida; }
int zop_bp(void) { return bp; }
