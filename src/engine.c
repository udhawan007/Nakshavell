#include "engine.h"
#include "swephexp.h"

void chart_ephemeris(const char *path) { swe_set_ephe_path(path); }

int chart_positions(double day, double lat, double lon, double *positions) {
    const int flags = SEFLG_SWIEPH | SEFLG_SIDEREAL;
    const int bodies[] = {SE_SUN, SE_MOON, SE_MARS, SE_MERCURY, SE_JUPITER,
                          SE_VENUS, SE_SATURN, SE_TRUE_NODE};
    double cusps[13], angles[10], result[6];
    char error[AS_MAXCH];
    swe_set_sid_mode(SE_SIDM_LAHIRI, 0, 0);
    if (swe_houses_ex(day, SEFLG_SIDEREAL, lat, lon, 'W', cusps, angles) < 0)
        return -1;
    positions[0] = angles[0];
    for (int i = 0; i < 8; ++i) {
        int actual = swe_calc_ut(day, bodies[i], flags, result, error);
        if (actual < 0 || !(actual & SEFLG_SWIEPH)) return -1;
        positions[i + 1] = result[0];
    }
    positions[9] = swe_degnorm(positions[8] + 180);
    return 0;
}

int chart_convert_julian(int y,int m,int d,int *out_y,int *out_m,int *out_d) {
    double jd, hours;
    if (swe_date_conversion(y,m,d,0,'j',&jd) < 0) return -1;
    swe_revjul(jd,SE_GREG_CAL,out_y,out_m,out_d,&hours);
    return 0;
}
