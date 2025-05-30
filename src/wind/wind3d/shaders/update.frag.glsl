precision highp float;

uniform sampler2D u_particles;
uniform sampler2D u_wind[3];
uniform vec3 u_wind_min;
uniform vec3 u_wind_max;
uniform float u_rand_seed;
uniform float u_speed_factor;
uniform float u_drop_rate;
uniform float u_drop_rate_bump;
uniform float u_num_lat;
uniform float u_num_lon;
uniform float u_num_alt;

uniform vec3 u_range_max;
uniform vec3 u_range_min;

varying vec2 v_tex_pos;

// pseudo-random generator
float rand(vec3 co) {
    return fract(sin(dot(co, vec3(12.9898, 78.233, 4375.854))) * 43758.5453);
}
    // === 3. 读取 RGB → decodeUVW（范围 [-50, 50]）
vec3 decode(vec3 c) {
    return mix(u_wind_min, u_wind_max, c);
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

    vec2 uv00_z0 = vec2(col0 * tileU + (u00 + 0.5 / width) * tileU, row0 * tileV + (v00 + 0.5 / height) * tileV);
    vec2 uv10_z0 = vec2(col0 * tileU + (u10 + 0.5 / width) * tileU, row0 * tileV + (v00 + 0.5 / height) * tileV);
    vec2 uv01_z0 = vec2(col0 * tileU + (u00 + 0.5 / width) * tileU, row0 * tileV + (v01 + 0.5 / height) * tileV);
    vec2 uv11_z0 = vec2(col0 * tileU + (u10 + 0.5 / width) * tileU, row0 * tileV + (v01 + 0.5 / height) * tileV);

    vec2 uv00_z1 = vec2(col1 * tileU + (u00 + 0.5 / width) * tileU, row1 * tileV + (v00 + 0.5 / height) * tileV);
    vec2 uv10_z1 = vec2(col1 * tileU + (u10 + 0.5 / width) * tileU, row1 * tileV + (v00 + 0.5 / height) * tileV);
    vec2 uv01_z1 = vec2(col1 * tileU + (u00 + 0.5 / width) * tileU, row1 * tileV + (v01 + 0.5 / height) * tileV);
    vec2 uv11_z1 = vec2(col1 * tileU + (u10 + 0.5 / width) * tileU, row1 * tileV + (v01 + 0.5 / height) * tileV);

    // ✅ 先取 RGB 原始值
    vec3 raw00 = texture2D(u_wind[0], uv00_z0).rgb;
    vec3 raw10 = texture2D(u_wind[0], uv10_z0).rgb;
    vec3 raw01 = texture2D(u_wind[0], uv01_z0).rgb;
    vec3 raw11 = texture2D(u_wind[0], uv11_z0).rgb;

    vec3 raw00z = texture2D(u_wind[0], uv00_z1).rgb;
    vec3 raw10z = texture2D(u_wind[0], uv10_z1).rgb;
    vec3 raw01z = texture2D(u_wind[0], uv01_z1).rgb;
    vec3 raw11z = texture2D(u_wind[0], uv11_z1).rgb;

    // ✅ 若任一原始值为 (0,0,0)，直接返回 -1
    if (
        length(raw00) < 0.0001 || length(raw10) < 0.0001 ||
        length(raw01) < 0.0001 || length(raw11) < 0.0001 ||
        length(raw00z) < 0.0001 || length(raw10z) < 0.0001 ||
        length(raw01z) < 0.0001 || length(raw11z) < 0.0001
    ) {
        return vec3(-1.0);
    }

    // ✅ 全部 decode 后再插值
    vec3 c00 = decode(raw00);
    vec3 c10 = decode(raw10);
    vec3 c01 = decode(raw01);
    vec3 c11 = decode(raw11);

    vec3 c00z = decode(raw00z);
    vec3 c10z = decode(raw10z);
    vec3 c01z = decode(raw01z);
    vec3 c11z = decode(raw11z);

    vec3 interp0 = mix(mix(c00, c10, frac.x), mix(c01, c11, frac.x), frac.y);
    vec3 interp1 = mix(mix(c00z, c10z, frac.x), mix(c01z, c11z, frac.x), frac.y);

    return mix(interp0, interp1, zFrac);
}

float boostSpeed(float speed) {
    float threshold = 1.0;  // 低于这个值会增强
    float minBoost = 2.0;   // 增强倍率最大值

    if (speed < threshold) {
        float t = speed / threshold;
        // 非线性放大（越小增幅越大）
        return mix(speed * minBoost, speed, t * t);
    } else {
        return speed;
    }
}

void main() {
    vec4 color = texture2D(u_particles, v_tex_pos);
    vec3 pos = vec3(
        color.r ,
        color.g,
        color.b ); // decode particle position from pixel RGBA
    vec3 samplevalue = sampleUVW(pos);
    bool isInvalid = all(equal(samplevalue, vec3(-1.0)));
    vec3 velocity = samplevalue;
    float speed_t = length(velocity) / length(u_wind_max);

    float distortion = cos(radians(pos.y * 180.0 - 90.0));
    vec3 dir = normalize(velocity);
    vec3 rangeSize = u_range_max - u_range_min;
    float rangeScale = length(rangeSize); // 范围越小 → 值越小
    float scaleFactor = clamp(rangeScale, 0.1, 1.0); // 避免除 0 或过小

    // 应用偏移（保留方向）
    // vec3 offset = vec3(-dir.x  , dir.y , dir.z ) * 0.01 * u_speed_factor;
    vec3 offset = vec3(-dir.x  , dir.y , dir.z ) * 0.007 * u_speed_factor * scaleFactor;
    pos = fract(1.0 + pos + offset);

    // 更稳定的 seed，避免重复值影响随机性
    vec3 seed = fract((pos + vec3(v_tex_pos, 0.0)) * u_rand_seed); // 保证 decorrelation

    float drop_rate = clamp(u_drop_rate + 0.6 * u_drop_rate_bump, 0.0, 1.0); // 限制 0~1
    float random_value = rand(seed);
    float drop = step(1.0 - drop_rate, random_value); // 如果 rand ≥ 1 - drop_rate，则 drop = 1
    drop = isInvalid ? 1.0 : drop;
    // 使用 decorrelated rand，避免相关值导致带状闪动
    vec3 randUnit = vec3(
        fract(rand(seed + vec3(1.23, 4.56, 7.89))),
        fract(rand(seed + vec3(9.87, 6.54, 3.21))),
        fract(rand(seed + vec3(2.22, 5.55, 8.88)))
    );

    // ✅ 控制随机位置在归一化范围内（u_range_min/max 由 JS 传入）
    vec3 random_pos = mix(u_range_min, u_range_max, randUnit);

    // drop = 1 表示触发重生（随机位置）
    pos = mix(pos, random_pos, drop);

    gl_FragColor = vec4(pos.xyz, step(0.0001, length(velocity+50.0)));

}
