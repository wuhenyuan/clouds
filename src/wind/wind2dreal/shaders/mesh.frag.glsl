precision mediump float;

uniform sampler2D u_wind;
uniform vec2 u_wind_min;
uniform vec2 u_wind_max;
uniform sampler2D u_color_ramp;
uniform float u_num_lat;
uniform float u_num_lon;
uniform float u_num_alt;


uniform vec3 u_range_max;
uniform vec3 u_range_min;


varying float v_opacity;
varying vec2 v_particle_pos;


float isZero(vec3 v) {
    return step(length(v), 0.001);
}



void main() {
    vec2 windRGB = texture2D(u_wind, v_particle_pos).rg;
    vec2 velocity = mix(u_wind_min, u_wind_max, windRGB);
    float speed_t = length(velocity) / length(vec3(15.0,15.0,15.0));

    vec2 ramp_pos = vec2(
        floor(16.0 * speed_t) / 16.0,
        fract(16.0 * speed_t)
    );
    vec4 rampColor = texture2D(u_color_ramp, ramp_pos);

    // ✅ 判断是否超出范围
    // bool in_range = all(greaterThanEqual(v_particle_pos, u_range_min)) &&
    //                 all(lessThanEqual(v_particle_pos, u_range_max));

    // ✅ 超出范围或无风速时设为透明
    // if (!in_range || (windRGB.x == 0.0 && windRGB.y == 0.0)) {
    //     rampColor.a = 0.0;
    // }

    if (windRGB.x == 0.0 && windRGB.y == 0.0) {
        rampColor.a = 0.0;
    }

    gl_FragColor = vec4(rampColor.rgb, rampColor.a * v_opacity* 0.9);
    // gl_FragColor = vec4(1.0,1.0,1.0, rampColor.a * v_opacity * 0.4 );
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