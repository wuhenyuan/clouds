precision highp float;

uniform sampler2D u_particles;
uniform sampler2D u_wind;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform float u_rand_seed;
uniform float u_speed_factor;
uniform float u_drop_rate;
uniform float u_drop_rate_bump;
uniform float u_num_lat;
uniform float u_num_lon;
uniform float u_num_alt;
uniform vec2 u_wind_res;
uniform vec3 u_range_max;
uniform vec3 u_range_min;

varying vec2 v_tex_pos;

// pseudo-random generator
const vec3 rand_constants = vec3(12.9898, 78.233, 4375.85453);
float rand(const vec2 co) {
    float t = dot(rand_constants.xy, co);
    return fract(sin(t) * (rand_constants.z + t));
}

vec2 lookup_wind(const vec2 uv) {
    vec2 px = 1.0 / u_wind_res;
    vec2 trueuv = vec2(uv.x, uv.y);
    vec2 grid = trueuv * u_wind_res;
    vec2 f = fract(grid);
    vec2 vc = floor(grid) * px;

    vec2 tl = texture2D(u_wind, vc).rg;
    vec2 tr = texture2D(u_wind, vc + vec2(px.x, 0.0)).rg;
    vec2 bl = texture2D(u_wind, vc + vec2(0.0, px.y)).rg;
    vec2 br = texture2D(u_wind, vc + px).rg;

    // ✅ 任意一个采样点为 (0,0) 则直接返回 (0,0)
    if (length(tl) < 0.0001 || length(tr) < 0.0001 || length(bl) < 0.0001 || length(br) < 0.0001) {
        return vec2(-1.0);
    }

    return mix(mix(tl, tr, f.x), mix(bl, br, f.x), f.y);
}

void main() {
    vec4 color = texture2D(u_particles, v_tex_pos);
    vec2 pos = vec2(
        color.r ,
        color.g ); // decode particle position from pixel RGBA
    vec2 lookup = lookup_wind(pos);
    bool isInvalid = all(equal(lookup, vec2(-1.0)));
    vec2 velocity = mix(u_wind_min, u_wind_max, lookup);
    float speed_t = length(velocity) / length(u_wind_max);

    vec2 dir = normalize(velocity);
    // vec3 rangeSize = u_range_max - u_range_min;
    // float rangeScale = length(rangeSize); // 范围越小 → 值越小
    // float scaleFactor = clamp(rangeScale, 0.01, 1.0); // 避免除 0 或过小

    // 应用偏移（保留方向）
        vec2 offset = vec2(dir.x , -dir.y) * 0.0003 * u_speed_factor;
    // vec3 offset = vec3(-velocity.x  , velocity.y , velocity.z ) * 0.0003 * u_speed_factor * scaleFactor;
    pos = fract(1.0 + pos + offset);

    // 更稳定的 seed，避免重复值影响随机性
    vec2 seed = fract((pos + vec2(v_tex_pos)) * u_rand_seed); // 保证 decorrelation

    float drop_rate = clamp(u_drop_rate + 0.6 * u_drop_rate_bump, 0.0, 1.0); // 限制 0~1
    float random_value = rand(seed);
    float drop = step(1.0 - drop_rate, random_value); // 如果 rand ≥ 1 - drop_rate，则 drop = 1
    drop = isInvalid ? 1.0 : drop;
    // 使用 decorrelated rand，避免相关值导致带状闪动
    // vec3 random_pos = vec3(
    //     fract(rand(seed + vec3(1.23, 4.56, 7.89))),
    //     fract(rand(seed + vec3(9.87, 6.54, 3.21))),
    //     fract(rand(seed + vec3(2.22, 5.55, 8.88)))
    // );
    // pos = mix(pos, random_pos, drop);

    // 使用 decorrelated rand，避免相关值导致带状闪动
    vec2 randUnit = vec2(
        fract(rand(seed + vec2(1.23, 4.56))),
        fract(rand(seed + vec2(9.87, 6.54)))
    );

    // ✅ 控制随机位置在归一化范围内（u_range_min/max 由 JS 传入）
    // vec3 random_pos = mix(u_range_min, u_range_max, randUnit);

    // drop = 1 表示触发重生（随机位置）
    pos = mix(pos, randUnit, drop);

    gl_FragColor = vec4(pos.xy,0.0, step(0.0001, length(velocity+50.0)));

}
