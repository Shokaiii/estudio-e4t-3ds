/* Siren14 (G.722.1 anexo C) para o Estúdio E4T 3DS: decodifica e codifica quadros de 20 ms (640 amostras, 32 kHz).
   Código de referência G.722.1 (ITU-T / Polycom), cópia do pjproject third_party/g7221. */
#include "defs.h"
void rmlt_coefs_to_samples(Word16 *coefs, Word16 *old_samples, Word16 *out_samples, Word16 dct_length, Word16 mag_shift);

#define L 640
#define R 28
#define MAXQ 4096                       /* quadros por chamada */
static unsigned char bits[MAXQ * 120];  /* até 120 bytes por quadro (48 kbit/s) */
static Word16 pcm[MAXQ * L];

/* estado do decodificador */
static Word16 dcoefs[L], dold[L], dolds[L], dmag, doldmag;
static Rand_Obj drand;
/* estado do codificador */
static Word16 ehist[L];

void *memset(void *d, int c, unsigned long n) { unsigned char *p = d; while (n--) *p++ = (unsigned char)c; return d; }
void *memcpy(void *d, const void *s, unsigned long n) { unsigned char *p = d; const unsigned char *q = s; while (n--) *p++ = *q++; return d; }

unsigned char *s14_bits(void) { return bits; }
Word16 *s14_pcm(void) { return pcm; }
int s14_max(void) { return MAXQ; }

void s14_iniciar(void) {
  int i;
  for (i = 0; i < L; i++) { dcoefs[i] = 0; dold[i] = 0; dolds[i] = 0; ehist[i] = 0; }
  dmag = 0; doldmag = 0;
  drand.seed0 = 1; drand.seed1 = 1; drand.seed2 = 1; drand.seed3 = 1;
}

/* n quadros de "bytes" bytes (palavras de 16 bits little-endian) em bits -> n*640 amostras em pcm */
void s14_decodificar(int n, int bytes) {
  int q, i;
  Word16 palavras[60];
  Bit_Obj b;
  for (q = 0; q < n; q++) {
    unsigned char *f = bits + q * bytes;
    for (i = 0; i < bytes / 2; i++) palavras[i] = (Word16)(f[2 * i] | (f[2 * i + 1] << 8));
    b.code_word_ptr = palavras; b.current_word = palavras[0]; b.code_bit_count = 0; b.number_of_bits_left = (Word16)(bytes * 8);
    decoder(&b, &drand, R, dcoefs, &dmag, &doldmag, dold, 0);
    rmlt_coefs_to_samples(dcoefs, dolds, pcm + q * L, L, dmag);
  }
}

/* n*640 amostras em pcm -> n quadros de "bytes" bytes em bits */
void s14_codificar(int n, int bytes) {
  int q, i;
  Word16 coefs[L], palavras[60];
  for (q = 0; q < n; q++) {
    Word16 mag = samples_to_rmlt_coefs(pcm + q * L, ehist, coefs, L);
    encoder((Word16)(bytes * 8), R, coefs, mag, palavras);
    unsigned char *f = bits + q * bytes;
    for (i = 0; i < bytes / 2; i++) { f[2 * i] = (unsigned char)(palavras[i] & 0xff); f[2 * i + 1] = (unsigned char)((palavras[i] >> 8) & 0xff); }
  }
}
