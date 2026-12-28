/* Cloth that is pulled over a body and lies in the folds that makes: threads that do not stretch, a stuff that does not like to be bent, a body it cannot get into, itself it cannot get through.
 * Our own, small steps and one round each (XPBD), all the small cores at once. sew.py writes the job, compiles this file and reads what comes out.      sew.exe job out
 * job: int32 head[16] = { magic, corners, threads, bends, keys, gx, gy, gz, shots, sdf keys, triangles, - }, float par[32], then the arrays in the order they are read below. Metres, seconds, kilogrammes. */
#include <math.h>
#include <omp.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
typedef float f; typedef struct { f x, y, z; } v3;
static v3 add(v3 a, v3 b) { v3 r = { a.x + b.x, a.y + b.y, a.z + b.z }; return r; }
static v3 sub(v3 a, v3 b) { v3 r = { a.x - b.x, a.y - b.y, a.z - b.z }; return r; }
static v3 mul(v3 a, f s) { v3 r = { a.x * s, a.y * s, a.z * s }; return r; }
static f dot(v3 a, v3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static v3 cross(v3 a, v3 b) { v3 r = { a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x }; return r; }
static void *take(FILE *in, size_t n, size_t size) { void *p = malloc(n * size + 64); if (n && fread(p, size, n, in) != n) { fprintf(stderr, "the job is too short\n"); exit(2); } return p; }

/** Which constraints may be solved at the same time: none of one colour share a corner. idx: per of them each; -> order, where each colour begins */
static int colours(const int *idx, int per, int n, int N, int *order, int *first) {
  unsigned long long *used = calloc(N, 8); unsigned char *c = malloc(n + 1); int most = 0, count[65] = { 0 };
  for (int i = 0; i < n; i++) { unsigned long long m = 0; for (int k = 0; k < per; k++) m |= used[idx[i * per + k]]; int q = 0; while (q < 63 && (m >> q & 1)) q++; c[i] = (unsigned char)q; for (int k = 0; k < per; k++) used[idx[i * per + k]] |= 1ull << q; count[q]++; if (q + 1 > most) most = q + 1; }
  first[0] = 0; for (int q = 0; q < most; q++) first[q + 1] = first[q] + count[q];
  int at[65]; memcpy(at, first, sizeof at); for (int i = 0; i < n; i++) order[at[c[i]]++] = i;
  free(used); free(c); return most;
}

int main(int argc, char **argv) {
  if (argc < 3) return 1; FILE *in = fopen(argv[1], "rb"); if (!in) return 1;
  int *h = take(in, 16, 4); f *p = take(in, 32, 4); const int N = h[1], NE = h[2], NB = h[3], K = h[4], gx = h[5], gy = h[6], gz = h[7], NO = h[8], KS = h[9], NT = h[10], G = gx * gy * gz;
  const f T = p[0], dt = p[1], calm = p[2], thick = p[6], rub = p[7], voxel = p[8], self = p[12], push = p[14], selfrub = p[15], most = p[17]; const v3 down = { p[3], p[4], p[5] }, corner = { p[9], p[10], p[11] }; const int every = p[13] < 1 ? 20 : (int)p[13], threads = p[16] < 1 ? 8 : (int)p[16];
  v3 *x = take(in, N, 12), *lies = take(in, N, 12); f *w = take(in, N, 4), *goes = take(in, N, 4); /* start; the cloth as it is cut, for who are neighbours; 1/kg, 0 held; how far it goes along with what carries it */
  int *e = take(in, 2 * (size_t)NE, 4); f *el = take(in, 2 * (size_t)NE, 4); int *b = take(in, 4 * (size_t)NB, 4); f *bc = take(in, 5 * (size_t)NB, 4); int *tri = take(in, 3 * (size_t)NT, 4);
  f *key = take(in, K, 4); v3 *carry = take(in, (size_t)K * N, 12); f *skey = take(in, KS, 4); f *field = take(in, (size_t)KS * G, 4); f *when = take(in, NO, 4); fclose(in);
  int *eo = malloc(4 * (size_t)(NE + 1)), *bo = malloc(4 * (size_t)(NB + 1)), ef[66], bf[66], EC = colours(e, 2, NE, N, eo, ef), BC = colours(b, 4, NB, N, bo, bf);
  v3 *v = calloc(N, 12), *was = malloc(12 * (size_t)N), *fix = malloc(12 * (size_t)N), *press = calloc(N, 12); int *hits = malloc(4 * (size_t)N);
  enum { NEAR = 40 }; int *near = malloc(4 * (size_t)N * NEAR), *many = calloc(N, 4), H = 1; while (H < 2 * N) H <<= 1; int *head = malloc(4 * (size_t)H), *next = malloc(4 * (size_t)N); const f cell = self * 1.6f, reach = self * 1.5f;
  FILE *out = fopen(argv[2], "wb"); int steps = (int)(T / dt + .5f), shot = 0; fprintf(stderr, "%d corners, %d threads in %d colours, %d bends in %d, %d steps\n", N, NE, EC, NB, BC, steps); omp_set_num_threads(threads); double t0 = omp_get_wtime();
  for (int s = 0; s < steps; s++) {
    const f t = s * dt; int k = 0; while (k < K - 2 && t >= key[k + 1]) k++; const f share = K > 1 && t < key[K - 1] ? dt / (key[k + 1] - key[k]) : 0; int q = 0; while (q < KS - 2 && t >= skey[q + 1]) q++; f a = KS > 1 ? (t - skey[q]) / (skey[q + 1] - skey[q]) : 0; a = a < 0 ? 0 : a > 1 ? 1 : a;
    const f *A = field + (size_t)q * G, *B = KS > 1 ? A + G : A; const v3 *c0 = carry + (size_t)k * N, *c1 = K > 1 ? c0 + N : c0; const f keep = 1.f / (1.f + calm * dt), ddt = 1.f / (dt * dt);
    if (self > 0 && s % every == 0) { /* who is near whom */
      memset(head, 255, 4 * (size_t)H);
      #define HASH(i, j, l) (((unsigned)(i) * 73856093u ^ (unsigned)(j) * 19349663u ^ (unsigned)(l) * 83492791u) & (unsigned)(H - 1))
      for (int i = 0; i < N; i++) { unsigned g = HASH((int)floorf(x[i].x / cell), (int)floorf(x[i].y / cell), (int)floorf(x[i].z / cell)); next[i] = head[g]; head[g] = i; }
      int i;
      #pragma omp parallel for schedule(static)
      for (i = 0; i < N; i++) { int c = 0, X = (int)floorf(x[i].x / cell), Y = (int)floorf(x[i].y / cell), Z = (int)floorf(x[i].z / cell); for (int d = 0; d < 27 && c < NEAR; d++) for (int j = head[HASH(X + d % 3 - 1, Y + d / 3 % 3 - 1, Z + d / 9 - 1)]; j >= 0 && c < NEAR; j = next[j]) if (j != i) { v3 r = sub(x[i], x[j]), u = sub(lies[i], lies[j]); if (dot(r, r) < reach * reach && dot(u, u) > 1.7f * 1.7f * self * self) { int seen = 0; for (int o = 0; o < c; o++) seen |= near[i * NEAR + o] == j; if (!seen) near[i * NEAR + c++] = j; } } many[i] = c; }
    }
    if (push != 0) { memset(press, 0, 12 * (size_t)N); for (int i = 0; i < NT; i++) { int *q3 = tri + 3 * i; v3 n = mul(cross(sub(x[q3[1]], x[q3[0]]), sub(x[q3[2]], x[q3[0]])), push / 6); for (int j = 0; j < 3; j++) press[q3[j]] = add(press[q3[j]], n); } }
    #pragma omp parallel
    {
      int i;
      #pragma omp for schedule(static)
      for (i = 0; i < N; i++) { v3 d = mul(sub(c1[i], c0[i]), share); if (w[i] == 0) { x[i] = add(x[i], d); was[i] = x[i]; continue; } v[i] = mul(add(v[i], mul(add(down, mul(press[i], w[i])), dt)), keep); f l = sqrtf(dot(v[i], v[i])); if (l > most) v[i] = mul(v[i], most / l); was[i] = add(x[i], mul(d, goes[i])); x[i] = add(was[i], mul(v[i], dt)); }
      for (int c = 0; c < EC; c++) {
        #pragma omp for schedule(static)
        for (i = ef[c]; i < ef[c + 1]; i++) { const int o = eo[i], m = e[2 * o], n = e[2 * o + 1]; const f ww = w[m] + w[n]; if (ww == 0) continue; v3 d = sub(x[n], x[m]); f l = sqrtf(dot(d, d)) + 1e-12f, C = l - el[2 * o]; const f soft = C < 0 ? el[2 * o + 1] * 6 : el[2 * o + 1]; d = mul(d, C / (l * (ww + soft * ddt))); x[m] = add(x[m], mul(d, w[m])); x[n] = sub(x[n], mul(d, w[n])); }
      }
      for (int c = 0; c < BC; c++) {
        #pragma omp for schedule(static)
        for (i = bf[c]; i < bf[c + 1]; i++) { const int o = bo[i], *j = b + 4 * o; const f *g = bc + 5 * o; const f ww = w[j[0]] * g[0] * g[0] + w[j[1]] * g[1] * g[1] + w[j[2]] * g[2] * g[2] + w[j[3]] * g[3] * g[3]; if (ww == 0) continue;
          v3 C = add(add(mul(x[j[0]], g[0]), mul(x[j[1]], g[1])), add(mul(x[j[2]], g[2]), mul(x[j[3]], g[3]))); C = mul(C, -1.f / (ww + g[4] * ddt)); for (int r = 0; r < 4; r++) x[j[r]] = add(x[j[r]], mul(C, w[j[r]] * g[r])); }
      }
      if (self > 0) {
        #pragma omp for schedule(static)
        for (i = 0; i < N; i++) { v3 d = { 0, 0, 0 }; int c = 0; if (w[i] > 0) for (int o = 0; o < many[i]; o++) { const int j = near[i * NEAR + o]; v3 r = sub(x[i], x[j]); f l = sqrtf(dot(r, r)) + 1e-9f; if (l < self) { const f half_ = w[j] > 0 ? .5f : 1; v3 u = mul(r, (self - l) * half_ / l), sl = sub(sub(x[i], was[i]), sub(x[j], was[j])); sl = sub(sl, mul(r, dot(sl, r) / (l * l))); f sm = sqrtf(dot(sl, sl)) + 1e-9f, lim = selfrub * (self - l); d = add(d, sub(u, mul(sl, .5f * (lim < sm ? lim / sm : 1)))); c++; } } fix[i] = d; hits[i] = c; }
        #pragma omp for schedule(static)
        for (i = 0; i < N; i++) if (hits[i]) x[i] = add(x[i], mul(fix[i], 1.f / (.5f + .5f * hits[i])));
      }
      #pragma omp for schedule(static)
      for (i = 0; i < N; i++) {
        if (w[i] == 0) continue;
        const f X = (x[i].x - corner.x) / voxel, Y = (x[i].y - corner.y) / voxel, Z = (x[i].z - corner.z) / voxel; const int I = (int)floorf(X), J = (int)floorf(Y), L = (int)floorf(Z);
        if (I >= 0 && J >= 0 && L >= 0 && I < gx - 1 && J < gy - 1 && L < gz - 1) {
          const f u = X - I, r = Y - J, z = Z - L; const size_t o = ((size_t)L * gy + J) * gx + I, dy = gx, dz = (size_t)gx * gy;
          #define AT(m) (A[o + (m)] + (B[o + (m)] - A[o + (m)]) * a)
          const f a0 = AT(0), a1 = AT(1), a2 = AT(dy), a3 = AT(dy + 1), a4 = AT(dz), a5 = AT(dz + 1), a6 = AT(dz + dy), a7 = AT(dz + dy + 1);
          const f b0 = a0 + (a1 - a0) * u, b1 = a2 + (a3 - a2) * u, b2 = a4 + (a5 - a4) * u, b3 = a6 + (a7 - a6) * u, c0_ = b0 + (b1 - b0) * r, c1_ = b2 + (b3 - b2) * r, far = c0_ + (c1_ - c0_) * z;
          if (far < thick) {
            v3 n = { ((a1 - a0) * (1 - r) + (a3 - a2) * r) * (1 - z) + ((a5 - a4) * (1 - r) + (a7 - a6) * r) * z, (b1 - b0) * (1 - z) + (b3 - b2) * z, c1_ - c0_ }; f l = sqrtf(dot(n, n));
            if (l > 1e-9f) { n = mul(n, 1 / l); const f out_ = (thick - far) * (l / voxel > .5f ? 1 : .5f); x[i] = add(x[i], mul(n, out_)); v3 sl = sub(x[i], was[i]); sl = sub(sl, mul(n, dot(sl, n))); f sm = sqrtf(dot(sl, sl)) + 1e-12f, lim = rub * out_; x[i] = sub(x[i], mul(sl, lim < sm ? lim / sm : 1)); }
          }
        }
        v[i] = mul(sub(x[i], was[i]), 1.f / dt);
      }
    }
    while (shot < NO && when[shot] <= t + dt * .5f) { fwrite(x, 12, N, out); shot++; f m = 0; for (int i = 0; i < N; i++) { f l = dot(v[i], v[i]); if (l > m) m = l; } fprintf(stderr, "[%.0f s] %.2f s, the fastest corner %.0f mm/s\n", omp_get_wtime() - t0, t, 1000 * sqrtf(m)); }
  }
  while (shot++ < NO) fwrite(x, 12, N, out); fclose(out); fprintf(stderr, "%.0f s\n", omp_get_wtime() - t0); return 0;
}
