/* What a painter asks a fine mesh: which place of it is nearest, and how much of the light round about gets to a place (rays over the half sphere, weighted with their cosine).      near.exe job out
 * job: int32 { magic, what (0 nearest, 1 light), corners, triangles, questions, rays, threads, - }, float { reach, lift, -, - }, corners xyz, triangles, places xyz, and for light their ways out.
 * out: nearest: int32 triangle, float b, c (shares of its second and third corner), distance; light: float share. */
#include <math.h>
#include <omp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef float f; typedef struct { f x, y, z; } v3; typedef struct { v3 lo, hi; int left, n; } box; /* n > 0: a leaf, left is its first triangle */
static v3 V(f x, f y, f z) { v3 r = { x, y, z }; return r; }
static v3 sub(v3 a, v3 b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); } static v3 add(v3 a, v3 b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); } static v3 mul(v3 a, f s) { return V(a.x * s, a.y * s, a.z * s); }
static f dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; } static v3 cross(v3 a, v3 b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
static v3 *P; static int *T, *O; static v3 *M; static box *B; static int nb;
static f axis(v3 a, int k) { return k == 0 ? a.x : k == 1 ? a.y : a.z; }
static int byk; static int cmp(const void *a, const void *b) { f d = axis(M[*(int *)a], byk) - axis(M[*(int *)b], byk); return d < 0 ? -1 : d > 0; }
static void build(int at, int from, int n) {
  box *b = B + at; b->lo = V(9e9f, 9e9f, 9e9f); b->hi = V(-9e9f, -9e9f, -9e9f); v3 lo = b->lo, hi = b->hi;
  for (int i = from; i < from + n; i++) { for (int k = 0; k < 3; k++) { v3 p = P[T[O[i] * 3 + k]]; b->lo = V(fminf(b->lo.x, p.x), fminf(b->lo.y, p.y), fminf(b->lo.z, p.z)); b->hi = V(fmaxf(b->hi.x, p.x), fmaxf(b->hi.y, p.y), fmaxf(b->hi.z, p.z)); } v3 m = M[O[i]]; lo = V(fminf(lo.x, m.x), fminf(lo.y, m.y), fminf(lo.z, m.z)); hi = V(fmaxf(hi.x, m.x), fmaxf(hi.y, m.y), fmaxf(hi.z, m.z)); }
  if (n <= 4) { b->left = from; b->n = n; return; }
  v3 d = sub(hi, lo); byk = d.x > d.y ? (d.x > d.z ? 0 : 2) : (d.y > d.z ? 1 : 2); qsort(O + from, n, 4, cmp); int l = nb; nb += 2; b->left = l; b->n = 0; build(l, from, n / 2); build(l + 1, from + n / 2, n - n / 2);
}
static f boxd(const box *b, v3 p) { f x = fmaxf(fmaxf(b->lo.x - p.x, p.x - b->hi.x), 0), y = fmaxf(fmaxf(b->lo.y - p.y, p.y - b->hi.y), 0), z = fmaxf(fmaxf(b->lo.z - p.z, p.z - b->hi.z), 0); return x * x + y * y + z * z; }
/** nearest place of a triangle (Ericson) */
static f tri(int t, v3 p, f *u, f *w) {
  v3 a = P[T[t * 3]], b = P[T[t * 3 + 1]], c = P[T[t * 3 + 2]], ab = sub(b, a), ac = sub(c, a), ap = sub(p, a); f d1 = dot(ab, ap), d2 = dot(ac, ap); f U, W;
  if (d1 <= 0 && d2 <= 0) { U = W = 0; } else { v3 bp = sub(p, b); f d3 = dot(ab, bp), d4 = dot(ac, bp); if (d3 >= 0 && d4 <= d3) { U = 1; W = 0; } else { f vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) { U = d1 / (d1 - d3); W = 0; } else { v3 cp = sub(p, c); f d5 = dot(ab, cp), d6 = dot(ac, cp); if (d6 >= 0 && d5 <= d6) { U = 0; W = 1; } else { f vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) { U = 0; W = d2 / (d2 - d6); } else { f va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) { W = (d4 - d3) / (d4 - d3 + d5 - d6); U = 1 - W; } else { f s = 1 / (va + vb + vc); U = vb * s; W = vc * s; } } } } } }
  *u = U; *w = W; v3 q = sub(p, add(a, add(mul(ab, U), mul(ac, W)))); return dot(q, q);
}
static int hit(v3 o, v3 d, f far) { /* is anything in the way */
  int stack[64], n = 0; stack[n++] = 0; v3 i = V(1 / d.x, 1 / d.y, 1 / d.z);
  while (n) { const box *b = B + stack[--n]; f x0 = (b->lo.x - o.x) * i.x, x1 = (b->hi.x - o.x) * i.x, y0 = (b->lo.y - o.y) * i.y, y1 = (b->hi.y - o.y) * i.y, z0 = (b->lo.z - o.z) * i.z, z1 = (b->hi.z - o.z) * i.z; f a = fmaxf(fmaxf(fminf(x0, x1), fminf(y0, y1)), fmaxf(fminf(z0, z1), 0)), e = fminf(fminf(fmaxf(x0, x1), fmaxf(y0, y1)), fminf(fmaxf(z0, z1), far)); if (a > e) continue;
    if (!b->n) { stack[n++] = b->left; stack[n++] = b->left + 1; continue; }
    for (int k = b->left; k < b->left + b->n; k++) { int t = O[k]; v3 p0 = P[T[t * 3]], e1 = sub(P[T[t * 3 + 1]], p0), e2 = sub(P[T[t * 3 + 2]], p0), h = cross(d, e2); f g = dot(e1, h); if (fabsf(g) < 1e-14f) continue; g = 1 / g; v3 s = sub(o, p0); f u = g * dot(s, h); if (u < 0 || u > 1) continue; v3 q = cross(s, e1); f w = g * dot(d, q); if (w < 0 || u + w > 1) continue; f r = g * dot(e2, q); if (r > 1e-6f && r < far) return 1; } }
  return 0;
}
int main(int argc, char **argv) {
  FILE *in = fopen(argv[1], "rb"); int h[8]; f p[4]; if (!in || argc < 3) return 1; fread(h, 4, 8, in); fread(p, 4, 4, in); const int N = h[2], F = h[3], Q = h[4], R = h[5]; P = malloc(12 * (size_t)N); T = malloc(12 * (size_t)F); v3 *q = malloc(12 * (size_t)Q), *n = malloc(12 * (size_t)Q); fread(P, 12, N, in); fread(T, 12, F, in); fread(q, 12, Q, in); if (h[1]) fread(n, 12, Q, in); fclose(in);
  O = malloc(4 * (size_t)F); M = malloc(12 * (size_t)F); B = malloc(sizeof(box) * (2 * (size_t)F + 2)); for (int i = 0; i < F; i++) { O[i] = i; M[i] = mul(add(P[T[i * 3]], add(P[T[i * 3 + 1]], P[T[i * 3 + 2]])), 1 / 3.f); } nb = 1; build(0, 0, F); omp_set_num_threads(h[6] < 1 ? 8 : h[6]);
  f *out = malloc(16 * (size_t)Q); int i;
  #pragma omp parallel for schedule(dynamic, 256)
  for (i = 0; i < Q; i++) if (h[1] == 0) {
    int stack[64], m = 0, best = -1; f far = p[0] * p[0], bu = 0, bw = 0; stack[m++] = 0;
    while (m) { const box *b = B + stack[--m]; if (boxd(b, q[i]) >= far) continue; if (b->n) { for (int k = b->left; k < b->left + b->n; k++) { f u, w, d = tri(O[k], q[i], &u, &w); if (d < far) { far = d; best = O[k]; bu = u; bw = w; } } } else { f a = boxd(B + b->left, q[i]), c = boxd(B + b->left + 1, q[i]); if (a < c) { stack[m++] = b->left + 1; stack[m++] = b->left; } else { stack[m++] = b->left; stack[m++] = b->left + 1; } } }
    memcpy(out + 4 * i, &best, 4); out[4 * i + 1] = bu; out[4 * i + 2] = bw; out[4 * i + 3] = sqrtf(far);
  } else {
    v3 z = n[i], x = fabsf(z.x) < .8f ? V(1, 0, 0) : V(0, 1, 0), y; x = sub(x, mul(z, dot(x, z))); x = mul(x, 1 / sqrtf(dot(x, x))); y = cross(z, x); v3 o = add(q[i], mul(z, p[1])); int open = 0; unsigned r = (unsigned)i * 2654435761u; f turn = (r >> 8) / 16777216.f;
    for (int k = 0; k < R; k++) { f u = (k + .5f) / R, a = 6.2831853f * (k * .61803399f + turn), s = sqrtf(u), c = sqrtf(1 - u); v3 d = add(add(mul(x, s * cosf(a)), mul(y, s * sinf(a))), mul(z, c)); open += !hit(o, d, p[0]); }
    out[i] = (f)open / R;
  }
  FILE *o = fopen(argv[2], "wb"); fwrite(out, h[1] ? 4 : 16, Q, o); fclose(o); return 0;
}
