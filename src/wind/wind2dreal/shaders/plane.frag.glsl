precision mediump float;

uniform sampler2D u_wind;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform vec2 u_wind_res;
uniform sampler2D u_color_ramp;

varying vec2 vUv;

void main() {
    // 获取当前像素的风速向量
    // vec2 px = 1.0 / u_wind_res; // u_wind_tex_size 是贴图尺寸 (cols, rows)
    // vec2 alignedUV = (floor(vUv * u_wind_res) + 0.5) * px;
    vec2 wind = texture2D(u_wind, vUv).rg;
    float v_opacity = 1.0;
    // 如果中心像素 RG 为 0，表示无风，输出白色
    if (wind.r == 0.0 && wind.g == 0.0) {
       v_opacity = 0.0;
        return;
    }

    // 映射到物理风速（归一化到 0~1 之间）
    vec2 velocity = mix(u_wind_min, u_wind_max, wind);
    float speed_t = clamp(length(velocity) / length(u_wind_max), 0.0, 1.0);

    // 用 speed_t 在 color ramp 中查颜色
    vec2 rampUV = vec2(speed_t, 0.5);
    vec4 rampColor = texture2D(u_color_ramp, rampUV);

    gl_FragColor = vec4(rampColor.rgb, 0.5 * v_opacity);
}
