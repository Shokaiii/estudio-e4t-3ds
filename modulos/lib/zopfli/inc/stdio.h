#pragma once
#include <stddef.h>
typedef struct FILE FILE;
#define stderr ((FILE*)0)
#define fprintf(...) ((void)0)
#define printf(...) ((void)0)
