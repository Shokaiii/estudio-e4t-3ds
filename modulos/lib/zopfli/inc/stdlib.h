#pragma once
#include <stddef.h>
void* malloc(size_t n); void free(void* p); void* realloc(void* p, size_t n); void* calloc(size_t a, size_t b);
void qsort(void* base, size_t n, size_t size, int (*cmp)(const void*, const void*));
void exit(int c);
#define EXIT_FAILURE 1
