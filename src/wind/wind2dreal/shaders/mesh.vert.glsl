uniform sampler2D u_positionTextures;
uniform float u_textureSize;
uniform float u_particles_size;
uniform float u_xmax;
uniform float u_xmin;
uniform float u_ymax;
uniform float u_ymin;
uniform float u_height;

attribute float a_index;
attribute float a_trailIndex;
attribute float alpha;
varying float v_opacity;
varying vec2 v_particle_pos;

void main() {

    vec3 pos = position;
    v_particle_pos = pos.xy;

    // 可选：设置透明度/衰减
    v_opacity = alpha;

    float truex = pos.r * (u_xmax - u_xmin) + u_xmin;
    float truey = pos.g * (u_ymax - u_ymin) + u_ymin;
    float truez = u_height;
    gl_PointSize = u_particles_size;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(truex,truey,truez, 1.0);
}

