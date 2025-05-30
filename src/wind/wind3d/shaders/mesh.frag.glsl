precision mediump float;

uniform sampler2D u_wind[3];
uniform vec3 u_wind_min;
uniform vec3 u_wind_max;
uniform sampler2D u_color_ramp;
uniform float u_num_lat;
uniform float u_num_lon;
uniform float u_num_alt;


uniform vec3 u_range_max;
uniform vec3 u_range_min;


varying float v_opacity;
varying vec3 v_particle_pos;


float isZero(vec3 v) {
    return step(length(v), 0.001);
}

vec3 decode(vec3 c) {
    float empty = isZero(c);
    vec3 decoded = mix(u_wind_min, u_wind_max, c);
    return mix(decoded, vec3(0.0), empty);
}

// GLSL 不支持动态数组索引，用函数封装
vec4 getWindTexture(int index, vec2 uv) {
    if (index == 0) return texture2D(u_wind[0], uv);
    if (index == 1) return texture2D(u_wind[1], uv);
    if (index == 2) return texture2D(u_wind[2], uv);
    return vec4(0.0);
}


vec3 sampleUVW(vec3 pos) {
    float lat_f = pos.y * (u_num_lat - 1.0);
    float lon_f = pos.x * (u_num_lon - 1.0);
    float alt_f = pos.z * (u_num_alt - 1.0);

    float lat0 = floor(lat_f);
    float lat1 = min(lat0 + 1.0, u_num_lat - 1.0);
    float lon0 = floor(lon_f);
    float lon1 = min(lon0 + 1.0, u_num_lon - 1.0);
    float alt0 = floor(alt_f);
    float alt1 = min(alt0 + 1.0, u_num_alt - 1.0);

    vec2 frac = vec2(fract(lon_f), fract(lat_f));
    float zFrac = fract(alt_f);

    float width = float(u_num_lon);
    float height = float(u_num_lat);

    float GRID = 10.0;
    float tileU = 1.0 / GRID;
    float tileV = 1.0 / GRID;

    // ✅ 高度层索引：从 0（低）到 N-1（高），需要反过来贴图索引
    float invLayer0 = float(u_num_alt - 1.0) - alt0;
    float invLayer1 = float(u_num_alt - 1.0) - alt1;

    float row0 = floor(invLayer0 / GRID);
    float col0 = mod(invLayer0, GRID);
    float row1 = floor(invLayer1 / GRID);
    float col1 = mod(invLayer1, GRID);

    float u00 = (lon0 + 0.5) / width;
    float u10 = (lon1 + 0.5) / width;
    float v00 = (lat0 + 0.5) / height;
    float v01 = (lat1 + 0.5) / height;

    vec2 uv00_z0 = vec2(col0 * tileU + u00 * tileU, row0 * tileV + v00 * tileV);
    vec2 uv10_z0 = vec2(col0 * tileU + u10 * tileU, row0 * tileV + v00 * tileV);
    vec2 uv01_z0 = vec2(col0 * tileU + u00 * tileU, row0 * tileV + v01 * tileV);
    vec2 uv11_z0 = vec2(col0 * tileU + u10 * tileU, row0 * tileV + v01 * tileV);

    vec2 uv00_z1 = vec2(col1 * tileU + u00 * tileU, row1 * tileV + v00 * tileV);
    vec2 uv10_z1 = vec2(col1 * tileU + u10 * tileU, row1 * tileV + v00 * tileV);
    vec2 uv01_z1 = vec2(col1 * tileU + u00 * tileU, row1 * tileV + v01 * tileV);
    vec2 uv11_z1 = vec2(col1 * tileU + u10 * tileU, row1 * tileV + v01 * tileV);

    vec3 c00 = decode(texture2D(u_wind[0], uv00_z0).rgb);
    vec3 c10 = decode(texture2D(u_wind[0], uv10_z0).rgb);
    vec3 c01 = decode(texture2D(u_wind[0], uv01_z0).rgb);
    vec3 c11 = decode(texture2D(u_wind[0], uv11_z0).rgb);
    vec3 interp0 = mix(mix(c00, c10, frac.x), mix(c01, c11, frac.x), frac.y);

    vec3 c00z = decode(texture2D(u_wind[0], uv00_z1).rgb);
    vec3 c10z = decode(texture2D(u_wind[0], uv10_z1).rgb);
    vec3 c01z = decode(texture2D(u_wind[0], uv01_z1).rgb);
    vec3 c11z = decode(texture2D(u_wind[0], uv11_z1).rgb);
    vec3 interp1 = mix(mix(c00z, c10z, frac.x), mix(c01z, c11z, frac.x), frac.y);

    return mix(interp0, interp1, zFrac);
}

void main() {
    vec3 windRGB = sampleUVW(v_particle_pos);
    vec3 velocity = windRGB;

    float speed_t = length(velocity) / length(u_wind_max);

    vec2 ramp_pos = vec2(
        floor(16.0 * speed_t) / 16.0,
        fract(16.0 * speed_t)
    );
    vec4 rampColor = texture2D(u_color_ramp, ramp_pos);

    // ✅ 判断是否超出范围
    bool in_range = all(greaterThanEqual(v_particle_pos, u_range_min)) &&
                    all(lessThanEqual(v_particle_pos, u_range_max));

    // ✅ 超出范围或无风速时设为透明
    if (!in_range || (windRGB.x == 0.0 && windRGB.y == 0.0)) {
        rampColor.a = 0.0;
    }

    gl_FragColor = vec4(rampColor.rgb, rampColor.a * v_opacity);
}

// void main() {
//     vec3 windRGB = sampleUVW(v_particle_pos);
//     // 计算速度与归一化速度值
//     vec3 velocity = windRGB;
//     float speed_t = length(velocity) / length(u_wind_max);
//     // float speed_t = length(velocity) / 100.0;

//     // color ramp 查表
//     vec2 ramp_pos = vec2(
//         floor(16.0 * speed_t) / 16.0,
//         fract(16.0 * speed_t)
//     );
//     vec4 rampColor = texture2D(u_color_ramp, ramp_pos);

//     // 当风场 RG 都为 0 时，置 alpha=0
//     if (windRGB.x == 0.0 && windRGB.y == 0.0) {
//         rampColor.a = 0.0;
//     }
//     // if (v_opacity < 0.96) discard;
    
//     gl_FragColor = vec4(rampColor.rgb,rampColor.a * v_opacity); // 渐变透明度
// }