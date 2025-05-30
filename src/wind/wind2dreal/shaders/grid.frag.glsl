precision mediump float;

uniform sampler2D u_wind;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform sampler2D u_color_ramp;
uniform vec2 u_wind_res;
uniform float u_grid_line_width; // 推荐 0.03

varying vec2 vUv;

void main() {
    vec2 px = 1.0 / u_wind_res;
    vec2 gridUV = (floor(vUv * u_wind_res) + 0.5) * px;

    vec2 wind = texture2D(u_wind, gridUV).rg;

    // 单元格内相对坐标
    vec2 cell = fract(vUv * u_wind_res);
    float line = step(cell.x, u_grid_line_width) + step(cell.y, u_grid_line_width);
    line += step(1.0 - cell.x, u_grid_line_width) + step(1.0 - cell.y, u_grid_line_width);
    line = clamp(line, 0.0, 1.0);

    vec4 lineColor = vec4(0.0,0.0,0.0,0.6);
    vec4 baseColor;

    // 如果风速为零，用灰色
    // if (wind.r == 0.0 && wind.g == 0.0) {
        baseColor = vec4(0.25); // 淡灰色
    // } else {
    //     // 非零风速混入色带
    //     vec2 velocity = mix(u_wind_min, u_wind_max, wind);
    //     float speed_t = clamp(length(velocity) / length(u_wind_max), 0.0, 1.0);
    //     vec4 rampColor = texture2D(u_color_ramp, vec2(speed_t, 0.5));
    //     baseColor = mix(vec4(0.65), rampColor.rgba, 0.6); // 灰底混合
    // }

    vec4 finalColor = mix(baseColor, lineColor, line);
    gl_FragColor = finalColor;
}