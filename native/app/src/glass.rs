//! What stands behind a glass float, blurred as the web client has it
//! (weather.css: `blur(2.5px) saturate(1.25)`): the picture so far is copied,
//! gone over twice, sideways and then up and down, and put back.

use glow::HasContext;

/// Of a Gaussian, logical px.
const SIGMA: f32 = 2.5;
const SATURATE: f32 = 1.25;

const VERT: &str = r#"#version 300 es
out highp vec2 uv;
void main() {
  uv = vec2(gl_VertexID & 1, gl_VertexID >> 1);
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
}"#;
// (Two neighbours a look: between them the texture is mixed by their weights.)
const FRAG: &str = r#"#version 300 es
precision highp float;
uniform sampler2D from;
uniform vec2 along;
uniform float sigma;
uniform float saturate;
in vec2 uv;
out vec4 o;
void main() {
  vec3 s = textureLod(from, uv, 0.0).rgb;
  float all = 1.0;
  for (float i = 1.0; i < 3.0 * sigma; i += 2.0) {
    float a = exp(-i * i / (2.0 * sigma * sigma));
    float b = exp(-(i + 1.0) * (i + 1.0) / (2.0 * sigma * sigma));
    vec2 at = along * (i + b / (a + b));
    s += (textureLod(from, uv + at, 0.0).rgb + textureLod(from, uv - at, 0.0).rgb) * (a + b);
    all += 2.0 * (a + b);
  }
  s /= all;
  o = vec4(mix(vec3(dot(s, vec3(0.213, 0.715, 0.072))), s, saturate), 1.0);
}"#;

/// For one size of pane: the copy, and what is gone over once.
struct Pair {
    size: (i32, i32),
    tex: [glow::NativeTexture; 2],
    to: glow::NativeFramebuffer,
}

pub struct Glass {
    prog: glow::NativeProgram,
    along: Option<glow::UniformLocation>,
    sigma: Option<glow::UniformLocation>,
    saturate: Option<glow::UniformLocation>,
    pairs: Vec<Pair>,
}

/// A program of the two shaders.
pub fn program(gl: &glow::Context, vert: &str, frag: &str) -> glow::NativeProgram {
    unsafe {
        let prog = gl.create_program().unwrap();
        for (kind, src) in [(glow::VERTEX_SHADER, vert), (glow::FRAGMENT_SHADER, frag)] {
            let s = gl.create_shader(kind).unwrap();
            gl.shader_source(s, src);
            gl.compile_shader(s);
            assert!(gl.get_shader_compile_status(s), "{}", gl.get_shader_info_log(s));
            gl.attach_shader(prog, s);
        }
        gl.link_program(prog);
        assert!(gl.get_program_link_status(prog), "{}", gl.get_program_info_log(prog));
        prog
    }
}

impl Glass {
    /// Leaves its program in use.
    pub fn new(gl: &glow::Context) -> Glass {
        let prog = program(gl, VERT, FRAG);
        unsafe {
            gl.use_program(Some(prog));
            gl.uniform_1_i32(gl.get_uniform_location(prog, "from").as_ref(), 1);
            let at = |n| gl.get_uniform_location(prog, n);
            Glass { prog, along: at("along"), sigma: at("sigma"), saturate: at("saturate"), pairs: vec![] }
        }
    }

    fn pair(&mut self, gl: &glow::Context, size: (i32, i32)) -> usize {
        if let Some(i) = self.pairs.iter().position(|p| p.size == size) {
            return i;
        }
        // (A pane that is drawn to another size leaves one for every step.)
        if self.pairs.len() > 7 {
            let p = self.pairs.remove(0);
            unsafe {
                p.tex.iter().for_each(|t| gl.delete_texture(*t));
                gl.delete_framebuffer(p.to);
            }
        }
        let tex = std::array::from_fn(|_| unsafe {
            let t = gl.create_texture().unwrap();
            gl.bind_texture(glow::TEXTURE_2D, Some(t));
            for (k, v) in [(glow::TEXTURE_MIN_FILTER, glow::LINEAR), (glow::TEXTURE_MAG_FILTER, glow::LINEAR), (glow::TEXTURE_WRAP_S, glow::CLAMP_TO_EDGE), (glow::TEXTURE_WRAP_T, glow::CLAMP_TO_EDGE)] {
                gl.tex_parameter_i32(glow::TEXTURE_2D, k, v as i32);
            }
            // (The screen may have no alpha, and what lacks one cannot be copied to what has it.)
            gl.tex_image_2d(glow::TEXTURE_2D, 0, glow::RGB8 as i32, size.0, size.1, 0, glow::RGB, glow::UNSIGNED_BYTE, glow::PixelUnpackData::Slice(None));
            t
        });
        let to = unsafe {
            let f = gl.create_framebuffer().unwrap();
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(f));
            gl.framebuffer_texture_2d(glow::FRAMEBUFFER, glow::COLOR_ATTACHMENT0, glow::TEXTURE_2D, Some(tex[1]), 0);
            gl.bind_framebuffer(glow::FRAMEBUFFER, None);
            f
        };
        self.pairs.push(Pair { size, tex, to });
        self.pairs.len() - 1
    }

    /// Blurs a box of the screen, px from its lower left corner. Leaves its own program, the box as the view and texture unit 1 with its picture.
    pub fn blur(&mut self, gl: &glow::Context, [x, y, w, h]: [i32; 4], scale: f32) {
        unsafe {
            gl.active_texture(glow::TEXTURE1);
            let i = self.pair(gl, (w, h));
            let p = &self.pairs[i];
            gl.bind_texture(glow::TEXTURE_2D, Some(p.tex[0]));
            gl.copy_tex_sub_image_2d(glow::TEXTURE_2D, 0, 0, 0, x, y, w, h);
            gl.use_program(Some(self.prog));
            gl.disable(glow::BLEND);
            gl.uniform_1_f32(self.sigma.as_ref(), SIGMA * scale);
            gl.bind_framebuffer(glow::FRAMEBUFFER, Some(p.to));
            gl.viewport(0, 0, w, h);
            gl.uniform_1_f32(self.saturate.as_ref(), 1.0);
            gl.uniform_2_f32(self.along.as_ref(), 1.0 / w as f32, 0.0);
            gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
            gl.bind_framebuffer(glow::FRAMEBUFFER, None);
            gl.bind_texture(glow::TEXTURE_2D, Some(p.tex[1]));
            gl.viewport(x, y, w, h);
            gl.uniform_1_f32(self.saturate.as_ref(), SATURATE);
            gl.uniform_2_f32(self.along.as_ref(), 0.0, 1.0 / h as f32);
            gl.draw_arrays(glow::TRIANGLE_STRIP, 0, 4);
            gl.enable(glow::BLEND);
        }
    }
}
